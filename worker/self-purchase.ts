import type { D1Database } from "@cloudflare/workers-types";

// The order endpoint never receives the agent login credential. This scoped marker
// is only a lookup key and cannot authenticate a request to the agent workbench.
export async function markAgentCheckout(request:Request, path:string, response:Response, hash:(s:string)=>Promise<string>) {
  if (!response.ok) return response;
  const issued=response.headers.get("Set-Cookie")?.match(/^agent_session=([a-f0-9]{64});/)?.[1];
  const current=path==="/api/agent/me" && request.headers.get("Cookie")?.match(/(?:^|;\s*)agent_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const session=issued || current;
  if (!session && path!=="/api/agent/logout") return response;
  const secure=new URL(request.url).protocol==="https:" ? "; Secure" : "";
  response.headers.append("Set-Cookie",`agent_checkout=${session ? await hash(session) : ""}; HttpOnly; SameSite=Lax; Path=/api/orders; Max-Age=${session ? 28800 : 0}${secure}`);
  return response;
}

// Personal Gmail ignores dots and plus labels. Leave other providers' local parts intact.
function mailbox(value:string) {
  const address=value.trim().toLowerCase();
  const [name,host]=address.split("@");
  if (host!=="gmail.com" && host!=="googlemail.com") return address;
  return name.split("+")[0].replaceAll(".","")+"@gmail.com";
}

// Must immediately follow the order insert in the same D1 batch. Only compare the
// actual promoter and their payee. A sibling agent's email is unrelated.
export function recordSelfOrder(db:D1Database, request:Request, orderId:string, code:string, email:string, now:number) {
  const marker=request.headers.get("Cookie")?.match(/(?:^|;\s*)agent_checkout=([a-f0-9]{64})(?:;|$)/)?.[1] || "";
  return db.prepare(`INSERT INTO agent_self_orders(orderId,promoterId,reason)
    WITH link AS (SELECT id,payeeId FROM active_agent_links WHERE referralCode=? AND changes()=1),
    owners AS (SELECT id FROM link UNION SELECT payeeId FROM link),
    addresses AS (
      SELECT lower(trim(email)) AS addr FROM partner_applications
        WHERE status='approved' AND kind='promotion' AND memberId IN owners
      UNION ALL SELECT lower(trim(email)) FROM agent_email WHERE agentId IN owners
      UNION ALL SELECT lower(trim(email)) FROM agent_self_email WHERE agentId IN owners
    ),
    personal AS (SELECT substr(addr,1,instr(addr,'@')-1) AS localPart, substr(addr,instr(addr,'@')+1) AS domain,addr FROM addresses),
    decision AS (
      SELECT id, CASE WHEN EXISTS(SELECT 1 FROM agent_sessions WHERE hash=? AND expiresAt>? AND agentId IN owners)
        THEN 'session'
        WHEN EXISTS(SELECT 1 FROM personal WHERE ?=CASE WHEN domain IN ('gmail.com','googlemail.com')
          THEN replace(substr(localPart,1,instr(localPart||'+','+')-1),'.','')||'@gmail.com' ELSE addr END)
        THEN 'email' END AS reason FROM link
    )
    SELECT ?,id,reason FROM decision WHERE reason IS NOT NULL`).bind(code,marker,now,mailbox(email),orderId);
}
