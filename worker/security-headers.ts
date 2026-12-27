import type { SkinSetting } from "../src/lib/site-skin";

// The application uses DOM Response types; declare only the Worker API we use.
declare class HTMLRewriter {
  on(selector: string, handler: { element(element: { setAttribute(name: string, value: string): void }): void }): HTMLRewriter;
  transform(response: Response): Response;
}

/** Apply to successful responses, errors, redirects and private APIs alike. */
export function secureResponse(request: Request, response: Response, skin?: SkinSetting | null): Response {
  if (response.status === 101) return response;
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  if (new URL(request.url).protocol === "https:") {
    // Do not opt unverified subdomains into HSTS or preload.
    headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  if (!(headers.get("Content-Type") || "").includes("text/html")) {
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  const nonce = crypto.randomUUID().replaceAll("-", "");
  headers.set("Content-Security-Policy", [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://static.cloudflareinsights.com`,
    "script-src-attr 'none'",
    // React uses style attributes for measured layouts and payment dialogs.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://musetoken.store https://api.musetoken.store https://*.alipay.com https://*.alipayobjects.com",
    "font-src 'self'",
    "connect-src 'self' wss://musetoken.store wss://api.musetoken.store https://api.musetoken.store https://cloudflareinsights.com",
    "media-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self' https://musetoken.store",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; "));
  // A response-specific nonce must never be reused from the browser/CDN HTML cache.
  // Fingerprinted JS, CSS and images keep their existing cache headers.
  headers.set("Cache-Control", "private, no-store");
  headers.delete("ETag");
  headers.delete("Content-Length");
  headers.delete("Last-Modified");
  // One streaming pass applies the skin and script nonces. Never buffer the
  // complete page or reuse nonces between requests.
  const rewriter = new HTMLRewriter().on("script", {
    element(element) { element.setAttribute("nonce", nonce); },
  });
  if (skin) rewriter.on("html", {
    element(element) {
      element.setAttribute("data-skin", skin.skin);
      element.setAttribute("data-skin-revision", String(skin.revision));
    },
  });
  return rewriter.transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
}
