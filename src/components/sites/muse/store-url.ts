export const storeApiBase = (process.env.NEXT_PUBLIC_STORE_API_BASE_URL || "").replace(/\/+$/, "");
export function storeApiUrl(path: string) {
  return storeApiBase ? `${storeApiBase}${path.startsWith("/") ? path : `/${path}`}` : path;
}
