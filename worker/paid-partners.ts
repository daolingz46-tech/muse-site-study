import type { D1Database } from "@cloudflare/workers-types";
import { partnerMemberships, partnerUpgradePlans } from "../src/lib/products";
import { deriveAgentPassword } from "./agent-ledger";
import { invite } from "./agent-access";

export const apiMembershipAvailable = `NOT EXISTS (SELECT 1 FROM orders WHERE product='partner' AND target=?
    AND supplierPlan IN ('api-basic','api-pro','api-max')
    AND (status IN ('reported','processing','complete') OR (status='pending' AND expiresAt>?)))`;

export const membershipAvailable = `NOT EXISTS (SELECT 1 FROM agent_email WHERE email=?)
  AND NOT EXISTS (SELECT 1 FROM partner_applications WHERE email=? AND status='approved')
  AND NOT EXISTS (SELECT 1 FROM orders WHERE product='partner' AND target=?
    AND supplierPlan IN ('partner-basic','partner-pro','partner-max')
    AND (status IN ('reported','processing','complete') OR (status='pending' AND expiresAt>?)))`;

// Claim only a verified payment. Foreign keys and the unique order/email constraints
// roll back the entire batch if a parallel activation wins the race.
export async function activateMembership(db: D1Database, id: string, send: Parameters<typeof invite>[4], ctx?: {waitUntil(promise:Promise<unknown>):void}) {
  const order = await db.prepare(`SELECT target,supplierPlan,amountCents,applicant,channel,intro FROM orders LEFT JOIN partner_checkout_profiles ON orderId=id
    WHERE id=? AND product='partner' AND status='processing' AND paidAt IS NOT NULL AND quantity=1`)
    .bind(id).first<{target:string;supplierPlan:string;amountCents:number;applicant:string|null;channel:string|null;intro:string|null}>();
  if (!order) return;
  const upgrade = partnerUpgradePlans.find(item => item.id === order.supplierPlan);
  if (upgrade) {
    if (upgrade.priceCents !== order.amountCents) throw Error("membership_upgrade_price");
    const now = Date.now();
    const current = await db.prepare(`SELECT p.agentId,p.tier FROM paid_partners p
      JOIN agent_email e ON e.agentId=p.agentId
      WHERE e.email=? AND p.tier=? AND e.verified=1`).bind(order.target, upgrade.fromTier).first<{agentId:string;tier:string}>();
    if (!current) throw Error("membership_upgrade_source");
    const payment = await db.prepare(`SELECT 1 FROM order_vibe_pay v JOIN orders o ON o.id=v.orderId
      WHERE v.orderId=? AND v.confirmedAt IS NOT NULL AND v.decision='ALLOW' AND o.status='processing' AND o.paidAt IS NOT NULL`).bind(id).first();
    if (!payment) return;
    const [claimed] = await db.batch([
      db.prepare(`INSERT OR IGNORE INTO partner_upgrades(orderId,agentId,fromTier,toTier,appliedAt)
        VALUES(?,?,?,?,NULL)`).bind(id,current.agentId,upgrade.fromTier,upgrade.toTier),
      db.prepare(`UPDATE paid_partners SET tier=?,rateBps=?,orderId=?
        WHERE agentId=? AND tier=? AND EXISTS (SELECT 1 FROM partner_upgrades WHERE orderId=? AND agentId=?)`)
        .bind(upgrade.toTier,upgrade.shareBps,id,current.agentId,upgrade.fromTier,id,current.agentId),
    ]);
    if (!claimed.meta.changes) return;
    await db.batch([
      db.prepare("UPDATE partner_upgrades SET appliedAt=? WHERE orderId=? AND appliedAt IS NULL").bind(now,id),
      db.prepare("INSERT INTO agent_audit(action,agentId,productKey,amountCents,rateBps,createdAt) VALUES('membership_upgrade',?,?,?,?,?)")
        .bind(current.agentId,upgrade.id,order.amountCents,upgrade.shareBps,now),
      db.prepare("UPDATE orders SET status='complete',completedAt=?,updatedAt=?,stockIssue=0 WHERE id=? AND status='processing'").bind(now,now,id),
    ]);
    return;
  }
  const plan = partnerMemberships.find(item => item.id === order.supplierPlan);
  // Existing checkouts retain their original price. Creation accepts only the current catalog price.
  const legacyBasic = plan?.id === "partner-basic" && order.amountCents === 990;
  if (!plan || (!legacyBasic && plan.priceCents !== order.amountCents)) throw Error("membership_price");
  const member = crypto.randomUUID(), application = crypto.randomUUID(), now = Date.now();
  if (plan.id.startsWith("api-")) {
    // A paid API membership needs owner onboarding, not a referral account.
    await db.batch([
      db.prepare(`INSERT INTO partner_applications(id,kind,applicant,email,channel,intro,createdAt)
        SELECT ?,'api',a.applicant,o.target,a.channel,? || a.intro,?
        FROM api_membership_orders a JOIN orders o ON a.orderId=o.id JOIN order_vibe_pay v ON v.orderId=o.id
        WHERE o.id=? AND o.status='processing' AND o.paidAt IS NOT NULL AND o.product='partner'
          AND o.supplierPlan=a.tier AND a.tier=? AND a.rateBps=? AND o.amountCents=?
          AND a.applicationId IS NULL AND v.confirmedAt IS NOT NULL AND v.decision='ALLOW'`)
        .bind(application,plan.label+" · 已付款 · 毛利分成 "+plan.shareBps/100+"% · ",now,id,plan.id,plan.shareBps,plan.priceCents),
      db.prepare(`UPDATE api_membership_orders SET applicationId=? WHERE orderId=? AND changes()=1`).bind(application,id),
      db.prepare(`UPDATE orders SET status='complete',completedAt=?,updatedAt=?,stockIssue=0
        WHERE id=? AND status='processing' AND changes()=1`).bind(now,now,id),
    ]);
    return;
  }
  const salt = crypto.randomUUID().replaceAll("-", "");
  const digest = await deriveAgentPassword(crypto.randomUUID() + crypto.randomUUID(), salt);
  const code = crypto.randomUUID().replaceAll("-", "");
  const name = order.applicant ?? plan.label + " · " + code.slice(0, 6);
  const email = order.target;
  await db.batch([
    db.prepare(`INSERT INTO agents(id,name,referralCode,status,createdAt)
      SELECT ?,?,?,'active',? FROM orders o JOIN order_vibe_pay v ON v.orderId=o.id
      WHERE o.id=? AND o.product='partner' AND o.target=? AND o.supplierPlan=? AND o.amountCents=?
        AND o.status='processing' AND o.paidAt IS NOT NULL AND v.confirmedAt IS NOT NULL AND v.decision='ALLOW'`)
      .bind(member,name,code,now,id,email,plan.id,order.amountCents),
    db.prepare("INSERT INTO agent_credentials(agentId,salt,passwordHash,iterations,createdAt) VALUES(?,?,?,100000,?)")
      .bind(member,salt,digest,now),
    db.prepare("INSERT INTO agent_email(agentId,email,salt) VALUES(?,?,?)").bind(member,email,salt),
    db.prepare("INSERT INTO agent_partners(agentId,createdAt) VALUES(?,?)").bind(member,now),
    db.prepare("INSERT INTO paid_partners(agentId,orderId,tier,rateBps,createdAt) VALUES(?,?,?,?,?)")
      .bind(member,id,plan.id,plan.shareBps,now),
    db.prepare(`INSERT INTO partner_applications(id,kind,applicant,email,channel,intro,createdAt,status,reviewedAt,memberId,mailState,mailAt,attempt,credentialSalt)
      VALUES(?,'promotion',?,?,?,?,?,'approved',?,?,'sending',?,?,?)`)
      .bind(application,name,email,order.channel ?? "官网购买",order.intro ?? plan.label+" · 永久有效 · 毛利分成 "+plan.shareBps/100+"%",now,now,member,now,id,salt),
    db.prepare("DELETE FROM partner_checkout_profiles WHERE orderId=?").bind(id),
    db.prepare("UPDATE partner_applications SET status='handled',reviewedAt=? WHERE kind='promotion' AND email=? AND status='pending'").bind(now,email),
    db.prepare("INSERT INTO agent_audit(action,agentId,productKey,amountCents,rateBps,createdAt) VALUES('membership_purchase',?,?,?,?,?)")
      .bind(member,plan.id,order.amountCents,plan.shareBps,now),
    db.prepare("UPDATE orders SET status='complete',completedAt=?,updatedAt=?,stockIssue=0 WHERE id=? AND status='processing'").bind(now,now,id),
  ]);
  // Access remains available by email code if the invitation needs resending.
  async function notify() {
    let state = "sent";
    try { await invite(db,member,salt,email,send); } catch { state = "failed"; }
    await db.prepare("UPDATE partner_applications SET mailState=?,mailAt=? WHERE id=? AND attempt=?")
      .bind(state,Date.now(),application,id).run();
  }
  if (ctx) ctx.waitUntil(notify());
  else await notify();
}
