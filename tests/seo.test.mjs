import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

test("exported public pages are readable without JavaScript and have unique metadata", () => {
  const xml = readFileSync("out/sitemap.xml", "utf8");
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
  assert.equal(urls.length, 13);
  assert.ok(urls.includes("https://musetoken.store/partner/"));
  assert.ok(urls.includes("https://musetoken.store/guides/order-help/"));
  assert.ok(urls.includes("https://musetoken.store/guides/partners/"));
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
    assert.match(html.split("</head>")[1].replace(/<script[\s\S]*?<\/script>/g, ""), /Muse|Gmail|Mail|GPT|Gemini|卡密大王/);
    assert.ok(!/^\/(admin|agent|orders|payment|api)\//.test(path));
    const json=html.match(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)?.[1];
    assert.ok(json,path+" missing JSON-LD");
    const graph=JSON.parse(json)["@graph"];
    const current=graph.find(node=>["WebPage","FAQPage"].includes(node["@type"]));
    assert.equal(current.url,url);
    assert.ok(!/DIRECT_|@example|access_token|[?&](ref|token|order)=/.test(json));
    if(current["@type"]==="FAQPage"){
      const body=html.replace(/<script[\s\S]*?<\/script>/g,"");
      for(const q of current.mainEntity) {
        assert.ok(body.includes(q.name));
        assert.ok(body.includes(q.acceptedAnswer.text));
      }
    }
    if(!path.startsWith("/guides/"))assert.ok(html.includes('href="/guides/order-help/"'));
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
    for (const path of ["/", "/account/", "/token/", "/gemini/", "/guides/muse-token/", "/guides/order-help/", "/guides/partners/"]) {
      const response = await mf.dispatchFetch(`https://musetoken.store${path}`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("X-Robots-Tag"), null);
      assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
      assert.equal(response.headers.get("Strict-Transport-Security"), "max-age=31536000");
      assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
      assert.equal(response.headers.get("X-Frame-Options"), "DENY");
      const csp = response.headers.get("Content-Security-Policy");
      const nonce = csp.match(/'nonce-([^']+)'/)[1];
      assert.ok((await response.text()).includes(`nonce="${nonce}"`));
      assert.match(csp, /object-src 'none'/);
      assert.doesNotMatch(csp, /unsafe-eval/);
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    }
    for (const path of ["/admin/", "/admin/agents/", "/agent/", "/orders/", "/payment/", "/?order=test", "/?token=test", "/?tb=private", "/?email=private", "/?ref=private", "/?phone=private", "/api/health", "/api/unknown"]) {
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

test("Only fingerprinted public assets are immutable. Skin and script nonce stream into each fresh document",async()=>{
  const mf=new Miniflare(convertV4MiniflareOptions({workers:[{
    name:"asset-test",modules:true,scriptPath:"temp/worker/index.js",compatibilityDate:"2026-10-01",d1Databases:{DB:"asset-test"},
    serviceBindings:{ASSETS:async request=>{
      const {pathname}=new URL(request.url);
      const script=pathname.endsWith(".js");
      return new Response(script?"window.ok=true;":"<html><script>test()</script></html>",{headers:{
        "Content-Type":script?"text/javascript":"text/html; charset=utf-8","ETag":"old","Cache-Control":"max-age=0","Last-Modified":"Tue, 01 Jan 2019 00:00:00 GMT"
      }});
    }}
  }]}));
  try {
    const db=await mf.getD1Database("DB");
    await db.prepare("CREATE TABLE site_skin(id INTEGER PRIMARY KEY, skin TEXT, revision INTEGER)").run();
    await db.prepare("INSERT INTO site_skin VALUES(1,'goat',9)").run();
    const get=path=>mf.dispatchFetch("https://musetoken.store"+path,{headers:{"If-None-Match":"old"}});
    const home=await get("/");
    assert.equal(home.headers.get("etag"),null);
    assert.equal(home.headers.get("last-modified"),null);
    assert.equal(home.headers.get("cache-control"),"private, no-store");
    const html=await home.text();
    assert.match(html,/data-skin="goat"/);
    assert.match(html,/data-skin-revision="9"/);
    assert.match(html,/<script nonce=/);
    await db.prepare("UPDATE site_skin SET skin='classic',revision=10").run();
    assert.match(await (await get("/partner/")).text(),/data-skin="classic"/);
    const file="/_next/static/chunks/0123456789abc.js";
    assert.match((await get(file)).headers.get("cache-control"),/immutable/);
    assert.equal((await get(file+"?token=test")).headers.get("cache-control"),"private, no-store");
    for(const path of ["/partner/checkout.js","/sites/muse/spring/skin.js","/_next/static/chunks/main.js"]) {
      assert.doesNotMatch((await get(path)).headers.get("cache-control"),/immutable/);
    }
  }finally{await mf.dispose();}
});
