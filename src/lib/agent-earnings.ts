export type ShareMode = "fixed" | "percent";

// Same integer-cent rounding and cap as agent_team_splits.
export function memberShare(pool: number, mode: ShareMode, value: number, quantity = 1) {
  return mode === "fixed" ? Math.min(pool, value * quantity) : Math.floor((pool * value + 5000) / 10000);
}

export type EarningsEstimate = {
  productKey: string;
  priceCents: number;
  cents: number | null;
  source: "quote" | "stock" | "history" | "fixed" | "missing";
};
