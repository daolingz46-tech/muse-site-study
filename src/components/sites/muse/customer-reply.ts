export async function sendCustomerReply(
  api: (path: string, input: unknown, timeoutMs: number) => Promise<unknown>,
  draft: { id: string; messageId: string; message: string }
) {
  // Keep only an opaque fingerprint and request ID across dialog reopens and reloads.
  const bytes = new TextEncoder().encode(JSON.stringify([draft.id, draft.messageId, draft.message]));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const key = "customer-reply-" + Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
  const requestId = sessionStorage.getItem(key) || crypto.randomUUID();
  sessionStorage.setItem(key, requestId);
  await api("customer-reply", { ...draft, requestId }, 30000);
  sessionStorage.removeItem(key);
}
