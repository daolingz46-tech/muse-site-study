export type Withdrawal = { id: string; amountCents: number; status: string; requestedAt: number; dueAt: number | null };
export type PendingWithdrawal = { requestId: string; amountCents: number; uncertain: boolean; payoutCodeId?: string };

export function readWithdrawals(value: unknown, agentId: string): Withdrawal[] {
  if (!value || typeof value !== "object" || !("agentId" in value) || value.agentId !== agentId || !("withdrawals" in value) || !Array.isArray(value.withdrawals)) throw new Error("提现记录读取失败，请重新登录");
  if (!value.withdrawals.every(w => w && typeof w.id === "string" && Number.isSafeInteger(w.amountCents) && w.amountCents > 0 && typeof w.status === "string" && Number.isFinite(w.requestedAt) && (w.dueAt == null || Number.isFinite(w.dueAt)))) throw new Error("提现记录异常，请联系店主");
  return value.withdrawals as Withdrawal[];
}

export function withdrawalKey(agentId: string) { return `agent-withdrawal-${agentId}`; }
export function recoverWithdrawal(agentId: string): PendingWithdrawal | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(withdrawalKey(agentId)) || "null");
    if (!value || typeof value !== "object" || !("requestId" in value) || typeof value.requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(value.requestId) || !("amountCents" in value) || !Number.isSafeInteger(value.amountCents) || Number(value.amountCents) <= 0 || !("uncertain" in value) || typeof value.uncertain !== "boolean" || ("payoutCodeId" in value && typeof value.payoutCodeId !== "string")) return null;
    return value as PendingWithdrawal;
  } catch { return null; }
}

export function checkLegacyWithdrawal(response: unknown, agentId: string, pending: PendingWithdrawal) {
  // An older server may ignore the requestId filter and return an incomplete recent list.
  if (!response || typeof response !== "object" || !("requestId" in response) || response.requestId !== pending.requestId)
    throw new Error("未能核对旧申请，请联系店主确认。");
  const records = readWithdrawals(response, agentId);
  if (!records.length) return null;
  if (records.length !== 1 || records[0].amountCents !== pending.amountCents)
    throw new Error("旧申请金额或记录异常，请联系店主核实。");
  return records[0];
}
