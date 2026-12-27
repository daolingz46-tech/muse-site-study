import type { D1Database } from "@cloudflare/workers-types";

const dayMs = 86_400_000;
const beijing = 8 * 3_600_000;

export function businessDay(now: number) {
  return Math.floor((now + beijing) / dayMs) * dayMs - beijing;
}

// A refund reverses the receipt and commission, but does not recover spent inventory.
// The commission view uses the original ledger amount after settlement.
const paidOrders = `WITH paid AS (
  SELECT o.id, date(o.paidAt/1000,'unixepoch','+8 hours') AS day, o.amountCents AS receipts,
    CASE WHEN cc.state='refunded' THEN o.amountCents ELSE 0 END AS refunds,
    CASE WHEN c.costCents>=0 THEN c.costCents END AS cost,
    CASE WHEN c.source='provisional' AND c.costCents>=0 THEN 1 ELSE 0 END AS estimated,
    CASE WHEN cc.state='refunded' OR a.orderId IS NULL THEN 0
         WHEN COALESCE(cc.state,'active')='active' AND a.ruleVersion>0
           AND a.commissionCents BETWEEN 0 AND o.amountCents THEN a.commissionCents END AS commission
  FROM business_orders o
  LEFT JOIN order_procurement_cost c ON c.orderId=o.id
  LEFT JOIN agent_order_commissions a ON a.orderId=o.id
  LEFT JOIN commission_controls cc ON cc.orderId=o.id
  WHERE o.paidAt>=? AND o.paidAt<? AND o.status IN ('processing','complete')
)`;
const review = "cost IS NULL OR estimated=1 OR commission IS NULL";
export const reviewFilter = ` AND id IN (${paidOrders} SELECT id FROM paid WHERE ${review})`;

export function reviewRange(status: string) {
  if (!/^review:\d{4}-\d{2}-\d{2}$/.test(status)) return null;
  const date = status.slice(7);
  const start = Date.parse(date + "T00:00:00+08:00");
  if (!Number.isFinite(start) || businessDate(start) !== date) return null;
  return [start, start + dayMs];
}

export function profitQuery(db: D1Database, today: number, days: number) {
  // SUM skips unknown costs and commissions. Count those gaps separately so
  // a partial subtotal can never be presented as a whole day's profit.
  return db.prepare(`${paidOrders}
    SELECT day, COUNT(*) AS orders, SUM(receipts) AS receipts, SUM(refunds) AS refunds,
      SUM(cost) AS cost, SUM(estimated) AS estimated,
      SUM(cost IS NULL) AS missing, SUM(commission IS NULL) AS uncertain,
      SUM(${review}) AS review,
      SUM(CASE WHEN cost IS NOT NULL THEN receipts-refunds END) AS grossBase,
      SUM(receipts-refunds-cost) AS gross,
      SUM(CASE WHEN cost IS NOT NULL THEN commission END) AS commission,
      SUM(receipts-refunds-cost-commission) AS profit
    FROM paid GROUP BY day`).bind(today - (days-1)*dayMs, today + dayMs);
}

function businessDate(start: number) {
  return new Date(start + beijing).toISOString().slice(0,10);
}

export function profitDays(rows: Record<string,string|number|null>[], today: number, days: number) {
  const byDate = new Map(rows.map(row => [row.day,row]));
  return Array.from({length: days}, (_,i) => {
    const day = businessDate(today - i*dayMs);
    return byDate.get(day) ?? {
      day, orders:0, receipts:0, refunds:0, cost:0, estimated:0, missing:0,
      uncertain:0, review:0, grossBase:0, gross:0, commission:0, profit:0,
    };
  });
}
