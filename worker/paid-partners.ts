import type { D1Database } from "@cloudflare/workers-types";
import { partnerMemberships, partnerUpgradePlans } from "../src/lib/products";
import { deriveAgentPassword } from "./agent-ledger";
import { type invite, prepareInvitation } from "./agent-access";

export const apiMembershipAvailable = `NOT EXISTS (SELECT 1 FROM orders WHERE product='partner' AND target=?
    AND supplierPlan IN ('api-basic','api-pro','api-max')
    AND (status IN ('reported','processing','complete') OR (status='pending' AND expiresAt>?)))`;

export { membershipAvailable } from "./free-partner";

// Claim only a verified payment. Foreign keys and the unique order/email constraints
// roll back the entire batch if a parallel activation wins the race.
export async function activateMembership(db: D1Database, id: string, send: Parameters<typeof invite>[4], ctx?: {waitUntil(promise:Promise<unknown>):void}) {
  const order = await db.prepare(`SELECT target,supplierPlan,amountCents,applicant,channel,intro FROM orders LEFT JOIN partner_checkout_profiles ON orderId=id
    WHERE id=? AND product='partner' AND status='processing' AND paidAt IS NOT NULL AND quantity=1`)
    .bind(id).first<{target:string;supplierPlan:string;amountCents:number;applicant:string|null;channel:string|null;intro:string|null}>();
  if (!order) return;
  // Previously created payment links retain their original terms.
  const currentUpgrade = partnerUpgradePlans.find(item => item.id === order.supplierPlan);
  const oldUpgrades = { "upgrade-basic-pro": 4000, "upgrade-basic-max": 7900, "upgrade-pro-max": 3900 };
  const upgrade = currentUpgrade && oldUpgrades[currentUpgrade.id] === order.amountCents
    ? {...currentUpgrade,priceCents:order.amountCents,shareBps:currentUpgrade.toTier==="partner-pro"?6000:8000}
    : currentUpgrade;
  if (upgrade) {
    if (upgrade.priceCents !== order.amountCents) throw Error("membership_upgrade_price");
    const now = Date.now();
    // Bind the payment to the original account even if the contact email changes.
    // Each statement depends on the preceding write, all in one D1 transaction.
    const [claim] = await db.batch([
      db.prepare(`UPDATE partner_upgrades SET appliedAt=?
        WHERE orderId=? AND appliedAt IS NULL AND fromTier=? AND toTier=?
          AND EXISTS (SELECT 1 FROM paid_partners p WHERE p.agentId=partner_upgrades.agentId AND p.tier=partner_upgrades.fromTier)
          AND EXISTS (SELECT 1 FROM orders o JOIN order_vibe_pay v ON v.orderId=o.id
            WHERE o.id=partner_upgrades.orderId AND o.status='processing' AND o.paidAt IS NOT NULL
              AND o.product='partner' AND o.supplierPlan=? AND o.amountCents=? AND o.quantity=1
              AND v.externalBuyerId=o.id AND v.confirmedAt IS NOT NULL AND v.decision='ALLOW')`)
        .bind(now,id,upgrade.fromTier,upgrade.toTier,upgrade.id,upgrade.priceCents),
      db.prepare(`UPDATE paid_partners SET tier=?,rateBps=?
        WHERE agentId=(SELECT agentId FROM partner_upgrades WHERE orderId=?) AND tier=? AND changes()=1`)
        .bind(upgrade.toTier,upgrade.shareBps,id,upgrade.fromTier),
      db.prepare(`INSERT INTO agent_audit(action,agentId,productKey,amountCents,rateBps,createdAt)
        SELECT 'membership_upgrade',agentId,?,?,?,? FROM partner_upgrades WHERE orderId=? AND changes()=1`)
        .bind(upgrade.id,upgrade.priceCents,upgrade.shareBps,now,id),
      db.prepare(`UPDATE orders SET status='complete',completedAt=?,updatedAt=?,stockIssue=0
        WHERE id=? AND status='processing' AND changes()=1`).bind(now,now,id),
    ]);
    if (!claim.meta.changes && !await db.prepare("SELECT 1 FROM partner_upgrades WHERE orderId=? AND appliedAt IS NOT NULL").bind(id).first())
      throw Error("membership_upgrade_conflict");
    return;
  }
  const current = partnerMemberships.find(item => item.id === order.supplierPlan);
  const legacyRate = current?.id === "partner-basic" && [490,990,1990].includes(order.amountCents) ? 4000
    : current?.id === "partner-pro" && order.amountCents === 5990 ? 6000
    : current?.id === "partner-max" && order.amountCents === 9900 ? 8000 : null;
  if (!current || (!legacyRate && (current.priceCents === 0 || current.priceCents !== order.amountCents))) throw Error("membership_price");
  const plan = {...current, shareBps:legacyRate ?? current.shareBps};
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
  const invitation=await prepareInvitation(email,send);
  await db.batch([
    db.prepare(`INSERT INTO agents(id,name,referralCode,status,createdAt)
      SELECT ?,?,?,'active',? FROM orders o JOIN order_vibe_pay v ON v.orderId=o.id
      WHERE o.id=? AND o.product='partner' AND o.target=? AND o.supplierPlan=? AND o.amountCents=?
        AND o.status='processing' AND o.paidAt IS NOT NULL AND v.confirmedAt IS NOT NULL AND v.decision='ALLOW'`)
      .bind(member,name,code,now,id,email,plan.id,order.amountCents),
    db.prepare("INSERT INTO agent_credentials(agentId,salt,passwordHash,iterations,createdAt) VALUES(?,?,?,100000,?)")
      .bind(member,salt,digest,now),
    db.prepare("INSERT INTO agent_email(agentId,email,salt,invitation,expires) VALUES(?,?,?,?,?)")
      .bind(member,email,salt,invitation.hash,invitation.expires),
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
    try { await invitation.deliver(); } catch { state = "failed"; }
    await db.prepare("UPDATE partner_applications SET mailState=?,mailAt=? WHERE id=? AND attempt=?")
      .bind(state,Date.now(),application,id).run();
  }
  if (ctx) ctx.waitUntil(notify());
  else await notify();
}
