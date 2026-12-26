import type { D1Database } from "@cloudflare/workers-types";
import { deriveAgentPassword } from "./agent-ledger";

export class ApplicationError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Input = Record<string, unknown>;
type Send = (id:string, email:string, code:string, password:string) => Promise<void>;
const conflict = () => new ApplicationError(409, "申请或账号状态已变化，请刷新后核对。");
const retryDelay = 120_000;

// A replacement email must never reset a bound, signed-in or independently reset account.
const canReplace = `EXISTS (
  SELECT 1 FROM active_agent_links l JOIN agent_credentials c ON c.agentId=l.id
  WHERE l.id=p.memberId AND c.salt=p.credentialSalt
    AND NOT EXISTS (SELECT 1 FROM agent_phones WHERE agentId=l.id)
    AND NOT EXISTS (SELECT 1 FROM agent_sessions WHERE agentId=l.id)
    AND NOT EXISTS (SELECT 1 FROM agent_team_removals WHERE memberId=l.id)
)`;

export async function listApplications(db:D1Database, url:URL) {
  const page = Number(url.searchParams.get("page") || "0");
  if (!Number.isSafeInteger(page) || page<0 || page>100000) throw new ApplicationError(400,"页码无效");
  const filter = url.searchParams.get("filter") || "open";
  const q = (url.searchParams.get("q") || "").trim().toLowerCase().slice(0,160);
  const open = "(p.status='pending' OR p.mailState='failed' OR (p.mailState='sending' AND p.mailAt<=?))";
  const where = filter==="open" ? open : filter==="all" ? "1" : "p.kind=?";
  if (!["open","all","api","promotion"].includes(filter)) throw new ApplicationError(400,"类型无效");
  const cutoff = Date.now()-retryDelay;
  const args = filter==="open" ? [cutoff] : filter==="all" ? [] : [filter];
  const [rows,parents] = await Promise.all([
    db.prepare(`SELECT p.id,p.kind,p.email,p.applicant,p.channel,p.intro,p.createdAt,p.status,p.reviewedAt,
      p.mailState,p.mailAt,a.name,a.referralCode,b.name AS parentName,
      CASE WHEN p.status='approved' AND (p.mailState!='sending' OR p.mailAt<=?) AND ${canReplace}
        THEN 1 ELSE 0 END AS canResend,
      EXISTS(SELECT 1 FROM agent_phones ph JOIN agent_credentials c ON ph.agentId=c.agentId AND ph.salt=c.salt
        WHERE ph.agentId=p.memberId) AS bound
      FROM partner_applications p LEFT JOIN agents a ON p.memberId=a.id
      LEFT JOIN agent_team t ON t.memberId=a.id LEFT JOIN agents b ON t.partnerId=b.id
      WHERE ${where} AND instr(lower(p.email||' '||p.applicant||' '||p.intro||' '||ifnull(a.name,'')),?)>0
      ORDER BY p.createdAt DESC,p.id LIMIT 21 OFFSET ?`).bind(cutoff,...args,q,page*20).all(),
    db.prepare("SELECT id,name FROM active_agent_links WHERE isPartner=1 AND partnerId IS NULL ORDER BY name").all(),
  ]);
  return {rows:rows.results.slice(0,20),more:rows.results.length>20,parents:parents.results};
}

export async function reviewApplication(db:D1Database, input:Input, send:Send) {
  const {action,id,password} = input;
  const now = Date.now();
  if (typeof id!=="string") throw new ApplicationError(400,"请选择申请");
  const row = await db.prepare(`SELECT p.kind,p.email,p.status,p.mailAt,p.memberId,a.referralCode
    FROM partner_applications p LEFT JOIN agents a ON p.memberId=a.id WHERE p.id=?`)
    .bind(id).first<{kind:string;email:string;status:string;mailAt:number;memberId:string;referralCode:string}>();
  if (!row) throw new ApplicationError(404,"申请不存在");
  if (action==="reject" || action==="handle") {
    if (action==="handle" && row.kind!=="api") throw new ApplicationError(400,"仅用于 API 接入");
    const updated = await db.prepare("UPDATE partner_applications SET status=?,reviewedAt=? WHERE id=? AND status='pending'")
      .bind(action==="reject"?"rejected":"handled",now,id).run();
    if (!updated.meta.changes) throw conflict();
    return {ok:true};
  }
  if (row.kind!=="promotion" || (action!=="approve" && action!=="resend")) throw new ApplicationError(400,"仅推广合作可开通二级代理");
  if (typeof password!=="string" || password.length<12 || password.length>256 || password.trim()!==password || /[\r\n\0]/.test(password))
    throw new ApplicationError(400,"请设置 12 至 256 位密码，首尾不能有空格");
  const attempt=crypto.randomUUID(), salt=crypto.randomUUID().replaceAll("-","");
  const digest=await deriveAgentPassword(password,salt);
  let code=row.referralCode;
  if (action==="approve") {
    if (row.status!=="pending") throw conflict();
    const name = typeof input.name==="string" ? input.name.trim() : "";
    const parent = typeof input.partnerId==="string" ? input.partnerId : "";
    if (!name || name.length>80 || /[\r\n]/.test(name) || !parent) throw new ApplicationError(400,"请填写代理名称并选择一级合伙人");
    if (typeof input.code!=="string" || !/^[a-f0-9]{32}$/.test(input.code)) throw new ApplicationError(400,"代理编号应为 32 位小写十六进制字符");
    code=input.code;
    const member=crypto.randomUUID();
    // The first insert claims a still-pending application. Every later write depends on
    // that new member via foreign keys, so losing a race rolls the entire batch back.
    try {
      await db.batch([
        db.prepare(`INSERT INTO agents(id,name,referralCode,status,createdAt)
          SELECT ?,?,?,'active',? FROM partner_applications WHERE id=? AND status='pending'
          AND EXISTS (SELECT 1 FROM active_agent_links WHERE id=? AND isPartner=1 AND partnerId IS NULL)`)
          .bind(member,name,code,now,id,parent),
        db.prepare("INSERT INTO agent_team(memberId,partnerId) VALUES(?,?)").bind(member,parent),
        db.prepare("INSERT INTO agent_credentials(agentId,salt,passwordHash,iterations,createdAt) VALUES(?,?,?,100000,?)")
          .bind(member,salt,digest,now),
        db.prepare(`UPDATE partner_applications SET status='approved',memberId=?,reviewedAt=?,mailState='sending',
          mailAt=?,attempt=?,credentialSalt=? WHERE id=? AND status='pending'`).bind(member,now,now,attempt,salt,id),
        db.prepare("INSERT INTO agent_audit(action,agentId,createdAt) VALUES('application_approve',?,?)").bind(member,now),
      ]);
    } catch (error) {
      const message=String(error);
      if (message.includes("partner_applications.email")) throw new ApplicationError(409,"该邮箱已开通过二级代理，请查看原申请。");
      if (message.includes("agents.referralCode")) throw new ApplicationError(409,"该代理编号已存在，请重新生成。");
      if (message.includes("constraint")) throw conflict();
      throw error;
    }
  } else {
    if (row.status!=="approved" || input.mailAt!==row.mailAt) throw conflict();
    const [claim]=await db.batch([
      db.prepare(`UPDATE partner_applications AS p SET mailState='sending',mailAt=?,attempt=?,credentialSalt=?
        WHERE id=? AND mailAt=? AND (mailState!='sending' OR mailAt<=?) AND ${canReplace}`)
        .bind(now,attempt,salt,id,row.mailAt,now-retryDelay),
      db.prepare(`UPDATE agent_credentials SET salt=?,passwordHash=? WHERE agentId=?
        AND EXISTS (SELECT 1 FROM partner_applications WHERE id=? AND attempt=?)`).bind(salt,digest,row.memberId,id,attempt),
      db.prepare(`INSERT INTO agent_audit(action,agentId,createdAt)
        SELECT 'application_resend',memberId,? FROM partner_applications WHERE id=? AND attempt=?`).bind(now,id,attempt),
    ]);
    if (!claim.meta.changes) throw conflict();
  }
  let mailState="sent";
  try { await send(attempt,row.email,code,password); }
  catch { mailState="failed"; }
  await db.prepare("UPDATE partner_applications SET mailState=? WHERE id=? AND attempt=?").bind(mailState,id,attempt).run();
  return {ok:true,mailState};
}
