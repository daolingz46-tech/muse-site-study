import type { StoreOrder } from "./OrderFlow";
export type SavedOrder = Pick<StoreOrder, "id" | "token" | "code" | "title">;
const key = "muse-order-receipts-v1";
function validOrders(value: unknown): SavedOrder[] {
  if (!Array.isArray(value)) return [];
  return value.filter((r): r is SavedOrder => r && typeof r.id === "string" && /^M[a-f0-9]{32}$/.test(r.id) && typeof r.token === "string" && /^[a-f0-9]{64}$/.test(r.token) && typeof r.code === "string" && /^\d{4}$/.test(r.code) && typeof r.title === "string").slice(0, 30);
}
export function readSavedOrders(): SavedOrder[] {
  try { return validOrders(JSON.parse(localStorage.getItem(key) || "[]")); }
  catch { return []; }
}
export function importSavedOrders(value: unknown): SavedOrder[] {
  const current = readSavedOrders();
  const merged = [...current, ...validOrders(value).filter(order => !current.some(saved => saved.id === order.id))].slice(0, 30);
  try { localStorage.setItem(key, JSON.stringify(merged)); } catch { /* Private browsing may disable storage. */ }
  return merged;
}
export function saveOrder(order: StoreOrder) {
  const refs = [{ id: order.id, token: order.token, code: order.code, title: order.title }, ...readSavedOrders().filter(r => r.id !== order.id)].slice(0, 30);
  try { localStorage.setItem(key, JSON.stringify(refs)); } catch { /* Private browsing may disable storage; order links still work. */ }
  return refs;
}

// Ordinary checkout should keep the product page shareable. Only an explicit
// copy/download action creates a receipt link with the lookup credential.
const tabReceipt = "muse-active-receipt";
export function readPaymentView(): Pick<SavedOrder, "id" | "token"> | undefined {
  const id = window.history.state?.musePayment;
  if (typeof id !== "string" || !/^M[a-f0-9]{32}$/.test(id)) return;
  const saved = readSavedOrders().find(order => order.id === id);
  if (saved) return saved;
  try {
    const ref = JSON.parse(sessionStorage.getItem(tabReceipt) || "null");
    if (ref?.id === id && typeof ref.token === "string" && /^[a-f0-9]{64}$/.test(ref.token)) return ref;
  } catch { /* The buyer can still open the saved receipt link. */ }
}

export function setPaymentView(order?: StoreOrder) {
  const state = {...window.history.state};
  if (order) state.musePayment = order.id;
  else delete state.musePayment;
  try {
    // Fall back to this tab only when the normal receipt store is unavailable.
    if (order && !readSavedOrders().some(r => r.id === order.id && r.token === order.token)) {
      sessionStorage.setItem(tabReceipt, JSON.stringify({id:order.id, token:order.token}));
    } else sessionStorage.removeItem(tabReceipt);
  } catch { /* Do not put a credential into the address bar to work around blocked storage. */ }
  const url = new URL(window.location.href);
  if (/(?:^|[#&])(?:order|token|o|tb)=/.test(url.hash)) url.hash = "";
  try { window.history.replaceState(state, "", url); }
  catch { /* A blocked History API must not turn a created order into a failed checkout. */ }
}
