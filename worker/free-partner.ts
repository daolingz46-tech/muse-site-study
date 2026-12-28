import type { D1Database } from "@cloudflare/workers-types";
import { christmasPartnerGift, partnerMemberships } from "../src/lib/products";
import { deriveAgentPassword } from "./agent-ledger";
import { ApplicationError } from "./partner-applications";

export const membershipAvailable = `NOT EXISTS (SELECT 1 FROM agent_email WHERE email=?)
  AND NOT EXISTS (SELECT 1 FROM partner_applications WHERE email=? AND status='approved')
  AND NOT EXISTS (SELECT 1 FROM orders WHERE product='partner' AND target=?
    AND supplierPlan IN ('partner-basic','partner-pro','partner-max')
    AND (status IN ('reported','processing','complete') OR (status='pending' AND expiresAt>?)))`;

export const standardPlan = partnerMemberships[0];

// The caller has consumed a one-use email challenge. Never trust a client tier or rate.
export async function enrollStandard(db:D1Database,email:string,applicant:string,channel:string,intro:string,fromGift=false) {
  const member=crypto.randomUUID(), now=Date.now();
  const salt=crypto.randomUUID().replaceAll("-","");
  const digest=await deriveAgentPassword(crypto.randomUUID()+crypto.randomUUID(),salt);
  const referral=crypto.randomUUID().replaceAll("-","");
  const [created]=await db.batch([
    db.prepare(`INSERT INTO agents(id,name,referralCode,status,createdAt)
      SELECT ?,?,?,'active',? WHERE ${membershipAvailable}`)
      .bind(member,applicant,referral,now,email,email,email,now),
    db.prepare("INSERT INTO agent_credentials(agentId,salt,passwordHash,iterations,createdAt) SELECT ?,?,?,100000,? WHERE changes()=1")
      .bind(member,salt,digest,now),
    db.prepare("INSERT INTO agent_email(agentId,email,salt,verified) SELECT ?,?,?,1 WHERE changes()=1")
      .bind(member,email,salt),
    db.prepare("INSERT INTO agent_partners(agentId,createdAt) SELECT ?,? WHERE changes()=1").bind(member,now),
    db.prepare("INSERT INTO paid_partners(agentId,tier,rateBps,createdAt) SELECT ?,?,?,? WHERE changes()=1")
      .bind(member,standardPlan.id,standardPlan.shareBps,now),
    db.prepare(`INSERT INTO partner_applications(id,kind,applicant,email,channel,intro,createdAt,status,reviewedAt,memberId)
      SELECT ?,'promotion',?,?,?,?,?,'approved',?,? WHERE changes()=1`)
      .bind(crypto.randomUUID(),applicant,email,channel,intro,now,now,member),
    // Attribute the first ten gifts (including legacy purchases) in the same transaction.
    // The standard tier stays free even when all holiday spots have been used.
    db.prepare(`INSERT INTO agent_audit(action,agentId,productKey,amountCents,rateBps,createdAt)
      SELECT 'membership_free',?,CASE WHEN ?=1 AND
        (SELECT COUNT(*) FROM orders WHERE partnerGift=1 AND paidAt IS NOT NULL) +
        (SELECT COUNT(*) FROM agent_audit WHERE action='membership_free' AND productKey=?) < ?
        THEN ? ELSE ? END,0,?,? WHERE changes()=1`)
      .bind(member,fromGift ? 1 : 0,christmasPartnerGift.paymentKey,christmasPartnerGift.limit,
        christmasPartnerGift.paymentKey,standardPlan.id,standardPlan.shareBps,now),
    db.prepare("UPDATE partner_applications SET status='handled',reviewedAt=? WHERE kind='promotion' AND email=? AND status='pending' AND changes()=1")
      .bind(now,email),
  ]);
  if(!created.meta.changes) throw new ApplicationError(409,"此邮箱已有账号或待支付订单，请登录工作台或查单。");
  return { member,salt };
}
