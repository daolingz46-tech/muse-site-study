import type { D1Database } from "@cloudflare/workers-types";
import { standardPlan } from "./free-partner";
import { deriveAgentPassword } from "./agent-ledger";

type BonusOrder = {
  id: string;
  product: string;
  amountCents: number;
  quantity: number;
  target: string;
  contactEmail: string | null;
  paidAt: number | null;
  status: string;
};

export async function queueStandardBonus(db: D1Database, order: BonusOrder) {
  if (order.product === "partner" || order.amountCents <= 10000 || order.quantity < 1 ||
      !order.paidAt || !["processing","complete"].includes(order.status)) return false;
  const email = String(order.contactEmail || order.target || "").trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return false;
  const now = Date.now();
  const result = await db.prepare(`INSERT OR IGNORE INTO partner_bonus_claims(orderId,email,createdAt,nextAttemptAt)
    SELECT id,?,?,? FROM orders o
    WHERE id=? AND paidAt IS NOT NULL AND status IN ('processing','complete')
      AND product!='partner' AND amountCents-coalesce(paymentTailCents,0)>10000 AND quantity>0
      AND lower(trim(coalesce(nullif(contactEmail,''),target)))=?
      AND NOT EXISTS (SELECT 1 FROM commission_controls WHERE orderId=o.id AND state='refunded')
      AND NOT EXISTS (SELECT 1 FROM paid_partners WHERE orderId=o.id)
      AND NOT EXISTS (SELECT 1 FROM agent_email WHERE email=?)
      AND NOT EXISTS (SELECT 1 FROM partner_applications WHERE email=? AND kind='promotion' AND status IN ('pending','approved'))`)
    .bind(email,now,now,order.id,email,email,email).run();
  return result.meta.changes === 1;
}

export type BonusClaim = { orderId: string; email: string };
export function pendingBonus(db: D1Database, proof: { email: string } | { invitation: string }) {
  const token = "invitation" in proof;
  return db.prepare(`SELECT orderId,email FROM eligible_partner_bonuses
    WHERE ${token ? "invitation=? AND expires>?" : "email=?"}
    ORDER BY createdAt,orderId LIMIT 1`)
    .bind(...(token ? [proof.invitation,Date.now()] : [proof.email])).first<BonusClaim>();
}

// Called only after an invitation match or a one-use email code. Repeat all
// eligibility checks at write time, including the paid checkout reservation.
export async function claimStandardBonus(db: D1Database, claim: BonusClaim, invitation?: string) {
  const member = crypto.randomUUID();
  const salt = crypto.randomUUID().replaceAll("-", "");
  const digest = await deriveAgentPassword(crypto.randomUUID() + crypto.randomUUID(), salt);
  const referral = crypto.randomUUID().replaceAll("-", "");
  const now = Date.now();
  const { email, orderId } = claim;
  const [result] = await db.batch([
    db.prepare(`UPDATE partner_bonus_claims SET claimedAt=?,invitation=NULL,expires=NULL
      WHERE orderId=? AND email=? AND (? IS NULL OR (invitation=? AND expires>?))
        AND EXISTS (SELECT 1 FROM eligible_partner_bonuses WHERE orderId=? AND email=?)
        AND NOT EXISTS (SELECT 1 FROM orders WHERE product='partner' AND target=?
          AND supplierPlan IN ('partner-basic','partner-pro','partner-max')
          AND (status IN ('reported','processing','complete') OR (status='pending' AND expiresAt>?)))`)
      .bind(now,orderId,email,invitation ?? null,invitation ?? null,now,orderId,email,email,now),
    db.prepare(`INSERT INTO agents(id,name,referralCode,status,createdAt)
      SELECT ?,'满额赠送 · 标准合伙人',?,'active',? WHERE changes()=1`).bind(member,referral,now),
    db.prepare(`INSERT INTO agent_credentials(agentId,salt,passwordHash,iterations,createdAt)
      SELECT ?,?,?,100000,? WHERE changes()=1`).bind(member,salt,digest,now),
    db.prepare(`INSERT INTO agent_email(agentId,email,salt,verified)
      SELECT ?,?,?,1 WHERE changes()=1`).bind(member,email,salt),
    db.prepare("INSERT INTO agent_partners(agentId,createdAt) SELECT ?,? WHERE changes()=1").bind(member,now),
    db.prepare(`INSERT INTO paid_partners(agentId,orderId,tier,rateBps,createdAt)
      SELECT ?,?,'partner-basic',?,? WHERE changes()=1`).bind(member,orderId,standardPlan.shareBps,now),
    db.prepare(`INSERT INTO partner_applications(id,kind,applicant,email,channel,intro,createdAt,status,reviewedAt,memberId,mailState,mailAt,attempt,credentialSalt)
      SELECT ?,'promotion','满额赠送 · 标准合伙人',?,'满额赠送','订单实付超过 ¥100，邮箱已验证',?,'approved',?,?,
        CASE WHEN sentAt IS NOT NULL THEN 'sent' END,sentAt,?,? FROM partner_bonus_claims WHERE orderId=? AND changes()=1`)
      .bind(crypto.randomUUID(),email,now,now,member,orderId,salt,orderId),
    db.prepare(`INSERT INTO agent_audit(action,agentId,productKey,amountCents,rateBps,createdAt)
      SELECT 'membership_bonus',?,'partner-basic',amountCents,?,? FROM orders WHERE id=? AND changes()=1`)
      .bind(member,standardPlan.shareBps,now,orderId),
    db.prepare(`UPDATE partner_bonus_claims SET revokedAt=?,invitation=NULL,expires=NULL
      WHERE email=? AND claimedAt IS NULL AND revokedAt IS NULL AND changes()=1`).bind(now,email),
  ]);
  return result.meta.changes ? { agentId:member,salt } : null;
}

// Append to the same transaction as the reversal. Preserve all ledgers and
// paid upgrades for owner review. Never disable an independently paid account.
export function reverseBonusStatements(db: D1Database, orderId: string, now: number, executionId?: string) {
  const reversed = `SELECT o.id FROM orders o WHERE o.id=? AND o.product!='partner'
    AND ${executionId ? "EXISTS (SELECT 1 FROM commission_control_audit a WHERE a.orderId=o.id AND a.stateAfter='refunded' AND a.executionId=? AND a.applied=1)" : "o.paidAt IS NULL AND o.status='cancelled' AND o.updatedAt=?"}`;
  const args = [orderId,executionId ?? now];
  const recipient = `SELECT p.agentId FROM paid_partners p WHERE p.orderId IN (${reversed})`;
  return [
    db.prepare(`UPDATE partner_bonus_claims SET revokedAt=?,invitation=NULL,expires=NULL
      WHERE orderId IN (${reversed}) AND revokedAt IS NULL`).bind(now,...args),
    db.prepare(`INSERT INTO agent_audit(action,agentId,productKey,createdAt)
      SELECT 'membership_bonus_reversed',p.agentId,p.tier,? FROM paid_partners p WHERE p.orderId IN (${reversed})
      AND NOT EXISTS (SELECT 1 FROM agent_audit a WHERE a.action='membership_bonus_reversed' AND a.agentId=p.agentId)`).bind(now,...args),
    db.prepare(`UPDATE agents SET status='disabled' WHERE id IN (${recipient}) AND status='active'`).bind(...args),
    db.prepare(`DELETE FROM agent_sessions WHERE agentId IN (${recipient})`).bind(...args),
    db.prepare(`UPDATE agent_email SET invitation=NULL,expires=NULL WHERE agentId IN (${recipient})`).bind(...args),
    db.prepare(`DELETE FROM partner_bonus_mail WHERE applicationId IN (
      SELECT id FROM partner_applications WHERE memberId IN (${recipient}))`).bind(...args),
  ];
}
