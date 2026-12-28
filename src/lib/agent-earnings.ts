export type ShareMode = "fixed" | "percent";

// Same integer-cent rounding and cap as agent_team_splits.
export function memberShare(pool: number, mode: ShareMode, value: number, quantity = 1) {
  return mode === "fixed" ? Math.min(pool, value * quantity) : Math.floor((pool * value + 5000) / 10000);
}

export const stockLabels = {
  available:"正常销售",
  soldOut:"已售罄",
  paused:"暂停销售",
  unknown:"销售状态待确认",
};
export type StockStatus = keyof typeof stockLabels;

export type EarningsEstimate = {
  stockStatus?: StockStatus;
  productKey: string;
  priceCents: number;
  cents: number | null;
  source: "manual" | "provisional" | "quote" | "stock" | "history" | "fixed" | "missing";
  reason?: "unset" | "upstream" | "cost" | "review";
  // Only the signed-in agent's rule, so refreshed prices never use a stale estimate.
  rule?: { mode: ShareMode; value: number };
};

export type AgentPrice = {
  productKey: string;
  name: string;
  priceCents: number;
  category: string;
  stockStatus?: StockStatus;
  available?: boolean;
  details?: readonly string[];
  commissionCents: number | null;
  rateBps?: number;
  splitBps?: number | null;
  takeHomeCents?: number | null;
  pendingReason?: EarningsEstimate["reason"];
};

// The price list and quotes refresh independently. Never show an amount for a previous rule.
export function catalogEarnings(item: AgentPrice, member: boolean, estimates: EarningsEstimate[]): EarningsEstimate | undefined {
  const percent = member ? item.splitBps : item.rateBps;
  const fixed = item.commissionCents;
  const rule = percent != null ? {mode:"percent", value:percent} as const
    : fixed != null ? {mode:"fixed", value:fixed} as const : undefined;
  const base = {productKey:item.productKey, priceCents:item.priceCents, rule};
  if (!rule) return {...base, cents:null, source:"missing", reason:"unset"};
  // A member's fixed share is capped by the actual parent commission.
  if (!member && rule.mode==="fixed") {
    if (rule.value>item.priceCents) return {...base, cents:null, source:"missing", reason:"review"};
    return {...base, cents:rule.value, source:"fixed"};
  }
  return estimates.find(e=>e.productKey===item.productKey && e.priceCents===item.priceCents &&
    e.rule?.mode===rule.mode && e.rule.value===rule.value);
}
