// Run browser scenarios against a fresh, loopback-only Worker, local D1 and
// the exported storefront. No production bindings, email or supplier traffic.
import { spawn } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const types = {
  ".html":"text/html; charset=utf-8", ".css":"text/css", ".js":"text/javascript",
  ".svg":"image/svg+xml", ".png":"image/png", ".jpg":"image/jpeg", ".ico":"image/x-icon",
  ".webp":"image/webp", ".avif":"image/avif", ".woff2":"font/woff2", ".xml":"application/xml",
  ".mp4":"video/mp4", ".txt":"text/plain", ".json":"application/json", ".webmanifest":"application/manifest+json"
};
const root = resolve("out");
function asset(request) {
  const path=decodeURIComponent(new URL(request.url).pathname);
  const file=resolve(root,"."+path+(path.endsWith("/")?"index.html":""));
  if(!file.startsWith(root+sep) || !statSync(file,{throwIfNoEntry:false})?.isFile()) return new Response(null,{status:404});
  return new Response(request.method==="HEAD"?null:readFileSync(file),{headers:{"Content-Type":types[extname(file)]??"application/octet-stream"}});
}
const scripts=process.argv.slice(2);
if (!scripts.length || scripts.some(name=>!/^[a-z0-9-]+-browser$/.test(name)))
  throw new Error("Pass local scenario names, e.g. node tests/local-store.mjs lookup-browser");

const mf=new Miniflare(convertV4MiniflareOptions({
  host:"127.0.0.1", port:0, workers:[{
    name:"local-store", modules:true, scriptPath:"temp/worker/index.js", compatibilityDate:"2026-10-01",
    d1Databases:{DB:"local-browser"}, serviceBindings:{ASSETS:asset},
    outboundService:async()=>new Response(null,{status:503}),
  }]
}));
try {
  const db=await mf.getD1Database("DB");
  for (const migration of readdirSync("migrations").filter(f=>f.endsWith(".sql")).sort()) {
    for(const sql of readFileSync("migrations/"+migration,"utf8").split(";").filter(s=>s.trim())) {
      await db.prepare(sql).run();
    }
  }
  const base=(await mf.ready).origin;
  if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw new Error("Loopback required");
  for(const name of scripts) {
    console.log("Starting "+name);
    const env={...process.env,TEST_BASE_URL:base};
    const child=spawn(process.execPath,["tests/"+name+".mjs"],{stdio:"inherit",env,windowsHide:true});
    const code=await new Promise((done,fail)=>{child.once("error",fail);child.once("exit",done);});
    if(code!==0) { console.error("FAILED "+name); process.exitCode=1; }
  }
} finally {
  await mf.dispose();
}
