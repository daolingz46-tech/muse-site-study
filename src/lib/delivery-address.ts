export function validDeliveryAddress(email: string) {
  const [local, domain, ...extra] = email.split("@");
  if (!local || !domain || extra.length || email.length > 254 || /[\s,;<>]/.test(email)) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  const labels = domain.split(".");
  return labels.length >= 2 && labels.every(label =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}
