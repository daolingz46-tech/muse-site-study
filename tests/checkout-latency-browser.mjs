import { chromium, expect } from "@playwright/test";
import { existsSync, statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { performance } from "node:perf_hooks";

// Local production bundle, no requests to external services or real orders.
const base="https://musetoken.store";
const measuring=process.argv.includes("--measure-only");
const browser=await chromium.launch({channel:"msedge",headless:true});

async function catalogStartup(path,mode){
  const page=await browser.newPage({viewport:{width:375,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
  const errors=[],requests=[];
  const gate=Promise.withResolvers();
  page.on("pageerror",e=>errors.push(e.name));
  if(mode==="late") await page.addInitScript(()=>{
    const now=performance.now.bind(performance);
    Object.defineProperty(performance,"now",{value:()=>now()+20_000});
  });
  await page.route("**/*",async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==base) return route.abort();
    if(!url.pathname.startsWith("/api/")){
      const file=resolve("out","."+url.pathname+(url.pathname.endsWith("/")?"index.html":""));
      if(!file.startsWith(resolve("out")+sep)||!existsSync(file))return route.abort();
      if(url.pathname.endsWith(".js"))await new Promise(done=>setTimeout(done,180));
      return route.fulfill({path:file});
    }
    if(url.pathname==="/api/catalog/custom"){
      const initial=url.searchParams.get("initial")==="1";
      requests.push(initial);
      const headers={"Cache-Control":"no-store"};
      if(initial && mode==="retry")return route.fulfill({status:503,headers,json:{}});
      if(mode==="late" && initial)return route.fulfill({headers,json:{items:[],holds:{},prices:{museOld:1200}}});
      await gate.promise;
      return route.fulfill({headers,json:{
        items:[],prices:{museOld:1800,vietnamPlus30:8900},holds:{muse310:"soldOut"},giftRemaining:1,
      }});
    }
    if(url.pathname==="/api/orders")errors.push("unexpected order");
    return route.fulfill({json:{ok:true,stock:{},counts:{}}});
  });
  try {
    await page.goto(base+path,{waitUntil:"domcontentloaded"});
    const offers=page.locator(".muse-offer");
    const buttons=page.locator(".muse-buy-action");
    if(mode==="retry"){
      const retry=page.getByRole("button",{name:/重新加载/}).first();
      await expect(retry).toBeEnabled();
      expect(requests).toEqual([true]);
      await retry.click();
      await expect(page.locator("dialog[open]")).toHaveCount(0);
    }
    if(path!=="/claude/"){
      await expect(buttons.first()).toBeDisabled();
      expect(await offers.allTextContents()).not.toEqual([]);
      expect((await offers.allTextContents()).join("")).not.toMatch(/¥(?:12|90)\b/);
    }
    gate.resolve();
    if(path==="/claude/"){
      await expect(page.getByText("此服务暂未上架")).toBeVisible();
    }else{
      await expect(buttons.first()).toBeEnabled();
      if(path==="/gpt/")await expect(page.locator(".muse-showcase")).toContainText("¥89");
      else {
        await expect(offers.filter({hasText:"超稳老号"}).first()).toContainText("¥18");
        await expect(page.getByRole("button",{name:/已售罄/})).toBeDisabled();
      }
    }
    expect(requests).toEqual(mode==="ready"?[true]:[true,false]);
    const timing=await page.evaluate(()=>{
      const [catalog]=performance.getEntriesByType("resource").filter(e=>e.name.includes("/api/catalog/custom?initial=1"));
      return {type:catalog?.initiatorType,early:catalog?.startTime<performance.getEntriesByType("navigation")[0].domContentLoadedEventStart};
    });
    expect(timing).toEqual({type:"link",early:true});
    expect(errors).toEqual([]);
    console.log("PASS",path,mode,"early price request, expected refreshes, no unintended checkout");
  }finally{
    gate.resolve();
    await page.close();
  }
}
try {
  if(!measuring){
    await catalogStartup("/","ready");
    await catalogStartup("/account/","late");
    await catalogStartup("/gpt/","retry");
    await catalogStartup("/claude/","retry");
  }
  for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce",serviceWorkers:"block"});
    const errors=[],orders=[],resources=new Set();
    let sent=0;
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/*", async route=>{
      const request=route.request(), url=new URL(request.url());
      if(url.origin!==base) return route.abort();
      if(!url.pathname.startsWith("/api/")){
        const file=resolve("out","."+url.pathname+(url.pathname.endsWith("/")?"index.html":""));
        if(!file.startsWith(resolve("out")+sep)||!existsSync(file))return route.abort();
        resources.add(file);
        return route.fulfill({path:file});
      }
      if(url.pathname==="/api/traffic"){
        await new Promise(resolve=>setTimeout(resolve,2100));
        return route.fulfill({json:{ok:true}}).catch(()=>{});
      }
      if(url.pathname==="/api/orders"){
        sent=performance.now();
        orders.push(request.postDataJSON());
        return route.fulfill({status:409,json:{message:"模拟订单，未付款"}});
      }
      const fixtures={
        "/api/catalog/custom":{items:[],holds:{},giftRemaining:0},
        "/api/availability":{stock:{}},
        "/api/catalog/sales":{counts:{}},
        "/api/vibe-pay/product":{configured:false,enabled:false,productKey:"",outProductId:""},
      };
      return route.fulfill({json:fixtures[url.pathname]||{ok:true}});
    });
    await page.goto(base+"/?utm_source=wechat&utm_campaign=sample_01",{waitUntil:"domcontentloaded"});
    const choose=page.getByRole("button",{name:/立即下单/}).first();
    await expect(choose).toBeEnabled();
    await choose.click();
    const email=page.getByLabel("收件邮箱");
    await email.fill("mock@example.com");
    await page.getByRole("checkbox").check();
    await page.getByRole("button",{name:"确认订单"}).click();
    const next=page.getByRole("button",{name:/继续下单/});
    await expect(next).toBeDisabled();
    const start=performance.now();
    await page.getByRole("checkbox").check();
    await expect(next).toBeEnabled({timeout:7500});
    const clicked=performance.now();
    await next.click();
    await expect.poll(()=>orders.length).toBe(1);
    await expect(page.getByText("模拟订单，未付款")).toBeVisible();
    const bytes=Array.from(resources).filter(f=>f.endsWith(".js")).reduce((sum,file)=>sum+statSync(file).size,0);
    const metrics={width,ackToSubmitMs:Math.round(clicked-start),submitToRequestMs:Math.round(sent-clicked),
      totalMs:Math.round(sent-start),loadedJsBytes:bytes};
    console.log(JSON.stringify(metrics));
    expect(errors).toEqual([]);
    expect(orders[0].acceptedTerms).toBe(true);
    expect(orders[0].trafficId).toMatch(/^[0-9a-f-]{36}$/);
    if(!measuring){
      expect(metrics.totalMs).toBeLessThan(1000);
      expect(orders[0].trafficContext.utmSource).toBe("wechat");
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
    await page.close();
  }
} finally { await browser.close(); }
