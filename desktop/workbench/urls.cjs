const ADMIN_URL = "https://musetoken.store/admin/";
const STORE_URL = "https://musetoken.store/";

function isAdminUrl(value) {
  try {
    const url = new URL(value);
    return url.origin === new URL(ADMIN_URL).origin && ["/admin", "/admin/", "/admin/agents", "/admin/agents/"].includes(url.pathname);
  } catch {
    return false;
  }
}

function safeExternalUrl(value) {
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && url.hostname) return url.href;
  } catch {
    return null;
  }
  return null;
}

module.exports = { ADMIN_URL, STORE_URL, isAdminUrl, safeExternalUrl };
