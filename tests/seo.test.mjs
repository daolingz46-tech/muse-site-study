import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

test("exported public pages are readable without JavaScript and have unique metadata", () => {
  const xml = readFileSync("out/sitemap.xml", "utf8");
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
  assert.equal(urls.length, 10);
  assert.ok(urls.some(url => url.endsWith("/claude/")));
  assert.ok(!urls.some(url => url.endsWith("/gemini-antigravity/")));
  const titles = new Set();
  const descriptions = new Set();
  for (const url of urls) {
    const path = new URL(url).pathname;
    const html = readFileSync(`out${path}index.html`, "utf8");
    const head = html.split("</head>")[0];
    assert.ok(head.includes(`rel="canonical" href="${url}"`), path);
    assert.ok(head.includes('name="robots" content="index, follow"'), path);
    titles.add(head.match(/<title>(.*?)<\/title>/)[1]);
    descriptions.add(head.match(/name="description" content="(.*?)"/)[1]);
    assert.match(html.split("</head>")[1].replace(/<script[\s\S]*?<\/script>/g, ""), /Muse|Gmail|Mail|GPT|Gemini/);
    assert.ok(!/admin|agent|order|payment/.test(path));
  }
  assert.equal(titles.size, urls.length);
  assert.equal(descriptions.size, urls.length);
  for (const path of ["admin", "admin/agents", "agent"]) {
    assert.match(readFileSync(`out/${path}/index.html`, "utf8").split("</head>")[0], /noindex/);
  }
  assert.match(readFileSync("out/robots.txt", "utf8"), /Sitemap: https:\/\/musetoken.store\/sitemap.xml/);
});

test("Worker excludes private responses, preserves public crawling, and redirects aliases", async () => {
  const mf = new Miniflare(convertV4MiniflareOptions({ workers: [{ name: "seo-test", modules: true, scriptPath: "temp/worker/index.js", compatibilityDate: "2026-10-01", serviceBindings: { ASSETS: async () => new Response('<html><script>window.ready=true</script>public</html>', { headers: { "Content-Type": "text/html" } }) } }] }));
  try {
    for (const path of ["/", "/account/", "/token/", "/gemini/", "/guides/muse-token/"]) {
      const response = await mf.dispatchFetch(`https://musetoken.store${path}`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("X-Robots-Tag"), null);
      assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
      assert.equal(response.headers.get("Strict-Transport-Security"), "max-age=31536000");
      const csp = response.headers.get("Content-Security-Policy");
      const nonce = csp.match(/'nonce-([^']+)'/)[1];
      assert.ok((await response.text()).includes(`nonce="${nonce}"`));
      assert.match(csp, /object-src 'none'/);
      assert.doesNotMatch(csp, /unsafe-eval/);
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    }
    for (const path of ["/admin/", "/admin/agents/", "/agent/", "/orders/", "/payment/", "/?order=test", "/?token=test", "/api/health", "/api/unknown"]) {
      const response = await mf.dispatchFetch(`https://musetoken.store${path}`);
      assert.match(response.headers.get("X-Robots-Tag"), /noindex/);
      assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    }
    const gemini = await mf.dispatchFetch("https://musetoken.store/gemini-antigravity/?utm_source=test", { redirect: "manual" });
    assert.equal(gemini.status, 308);
    assert.equal(gemini.headers.get("Location"), "https://musetoken.store/gemini/?utm_source=test");
    const http = await mf.dispatchFetch("http://musetoken.store/token/", { redirect: "manual" });
    assert.equal(http.status, 308);
    assert.equal(http.headers.get("Location"), "https://musetoken.store/token/");
    const response = await mf.dispatchFetch("https://api.musetoken.store/token/?utm_source=test", { redirect: "manual" });
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("Location"), "https://musetoken.store/token/?utm_source=test");
    assert.equal(response.headers.get("Strict-Transport-Security"), "max-age=31536000");
    const a = await mf.dispatchFetch("https://musetoken.store/");
    const b = await mf.dispatchFetch("https://musetoken.store/");
    assert.notEqual(a.headers.get("Content-Security-Policy"), b.headers.get("Content-Security-Policy"));
  } finally { await mf.dispose(); }
});
