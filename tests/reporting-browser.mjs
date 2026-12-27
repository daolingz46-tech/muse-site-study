import {chromium,expect} from "@playwright/test";
import {existsSync,mkdirSync} from "node:fs";
import {resolve,sep} from "node:path";

const base="https://musetoken.store";
const browser=await chromium.launch({channel:"msedge",headless:true});
const days=Array.from({length:30},(_,i)=>{
  const day=new Date(Date.UTC(2026,11,28-i)).toISOString().slice(0,10);
  const missing=i===1,loss=i===3,estimated=i===5;
  const receipts=[27650,12300,17230,14995,30210,12590,22650][i%7];
  const cost=missing?null:Math.round(receipts*0.6);
  const commission=loss?0:Math.round(receipts*0.14);
  const refunds=loss?receipts:0,gross=missing?null:receipts-refunds-cost;
  return {day,orders:missing?1:8,receipts,refunds,cost,commission:missing?null:commission,gross,
    grossBase:missing?null:receipts-refunds,profit:missing?null:gross-commission,
    missing:+missing,estimated:+estimated,uncertain:0,review:+(missing||estimated)};
});
const stats={visits:32,visitors:25,pageViews:47,orderingVisitors:6,payingVisitors:3,returningVisitors:9,unidentified:0};
const traffic={summary:stats,rows:[],recent:[{platform:"来源未知",channel:"unknown",landingPage:"/",evidence:"unknown",
  previousPlatform:"Microsoft Copilot",previousCampaign:"sample",createdAt:Date.now(),previousAt:Date.now()-86400000}],
  coverage:{directEvidence:19,referral:5,reported:3,previous:2,unknown:3},unattributedOrders:0};
const summary={total:231,completed:140,todayCents:27650,revenueCents:155923,processing:1,awaiting:3};
mkdirSync("temp/evidence",{recursive:true});
try{
  for(const width of [390,1440]){
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce",serviceWorkers:"block"});
    const errors=[],requests=[];
    let release, financeStatus=200, orderDelay=0;
    const finance=new Promise(resolve=>{release=resolve;});
    page.setDefaultTimeout(6000);
    page.on("pageerror",e=>errors.push(e.message));
    await page.routeWebSocket("**/*",ws=>ws.close());
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==base)return route.abort();
      if(!url.pathname.startsWith("/api/")){
        const file=resolve("out","."+url.pathname+(url.pathname.endsWith("/")?"index.html":""));
        return file.startsWith(resolve("out")+sep)&&existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      requests.push(url.pathname+url.search);
      const respond=json=>route.fulfill({json});
      if(url.pathname==="/api/agent/balance"){
        await finance;
        if(financeStatus!==200)return route.fulfill({status:financeStatus,json:{message:"结算不可用"}});
        return respond({agentId:"test",availableCents:500,pendingCents:200,reservedCents:0,paidCents:0,debtCents:0,reserveShortfallCents:0,hasHold:false});
      }
      if(url.pathname==="/api/agent/orders" && orderDelay) await new Promise(done=>setTimeout(done,orderDelay));
      const data={
        "/api/admin/orders":{stamp:1,orders:[],page:0,summary,business:summary,count:{total:0},dailyProfit:days.slice(0,url.searchParams.has("days")?30:1)},
        "/api/admin/orders-updated":{stamp:1},"/api/admin/withdrawal-count":{count:0,applications:0},
        "/api/admin/traffic":traffic,"/api/admin/visits":{summary:{today:15,last7Days:32,total:60},recent:[]},
        "/api/agent/me":{id:"test",name:"演示代理",referralCode:"a".repeat(32),role:"partner",membership:{tier:"partner-basic",rateBps:4000},emailBound:true},
        "/api/agent/orders":{agentId:"test",orders:[{code:"1234",title:"示例商品",status:"complete",createdAt:Date.now(),commissionCents:100,commissionState:"matured",ruleVersion:1}]},
        "/api/agent/withdrawals":{agentId:"test",withdrawals:[]},
        "/api/catalog/custom":{items:[],holds:{},giftRemaining:0},"/api/catalog/sales":{counts:{}},
        "/api/skin":{skin:"spring",revision:1},
      };
      return respond(data[url.pathname]||{ok:true});
    });
    const fits=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.goto(base+"/admin/");
    await expect(page.locator(".owner-profit")).toBeVisible();
    await page.waitForTimeout(220);
    expect(requests.filter(s=>s.startsWith("/api/admin/orders?"))).toHaveLength(1);
    expect(requests).not.toContain("/api/admin/tutorial");
    await fits();
    await page.locator(".owner-overview").screenshot({path:"temp/evidence/overview-"+width+".png"});
    await page.locator(".owner-net-profit").click();
    await expect(page.locator(".profit-plot button")).toHaveCount(7);
    await expect(page.locator(".source-coverage h3")).toContainText("75.0%");
    await page.locator(".profit-plot button").nth(3).click();
    await expect(page.locator(".profit-trend figcaption")).toContainText("−¥89.97");
    await page.locator(".profit-insights").screenshot({path:"temp/evidence/profit-"+width+".png"});
    await page.locator(".profit-plot button").nth(5).click();
    await expect(page.locator(".profit-trend figcaption")).toContainText("待核实");
    await page.getByRole("button",{name:"近 30 天"}).click();
    await expect(page.locator(".profit-plot button")).toHaveCount(30);
    await page.locator(".profit-measures button").first().click();
    await expect(page.locator(".profit-trend figcaption")).toContainText("¥123.00");
    await page.locator(".source-coverage").screenshot({path:"temp/evidence/sources-"+width+".png"});
    await page.getByText("最近 50 条来源记录与依据").click();
    await expect(page.locator(".source-clue")).toContainText("Microsoft Copilot");
    await fits();
    await page.locator(".profit-trend figcaption button").click();
    await expect.poll(()=>requests.some(path=>decodeURIComponent(path).includes("status=review:2026-12-27"))).toBe(true);
    await page.goto(base+"/agent/");
    await expect(page.getByText("示例商品",{exact:true})).toBeVisible({timeout:3000});
    await expect(page.locator(".agent-page")).not.toContainText("采购成本");
    await page.getByRole("link",{name:"佣金提现",exact:true}).click();
    await expect(page.getByText("正在核对余额和提现记录…")).toBeVisible();
    release();
    await expect(page.locator("#agent-settlement")).toBeVisible();
    await fits();
    financeStatus=503;
    await page.getByRole("button",{name:"刷新",exact:true}).click();
    await expect(page.getByText(/已暂停提现/)).toBeVisible();
    await expect(page.locator("#agent-settlement")).toHaveCount(0);
    financeStatus=200;
    await page.getByRole("button",{name:"重新核对"}).click();
    await expect(page.locator("#agent-settlement")).toBeVisible();
    orderDelay=400;financeStatus=401;
    await page.goto(base+"/agent/");
    await expect(page.locator(".agent-login")).toBeVisible();
    await page.waitForTimeout(orderDelay+300);
    await expect(page.locator(".agent-login")).toBeVisible();
    await expect(page.getByText("示例商品",{exact:true})).toHaveCount(0);
    await page.goto(base+"/");
    await expect(page.getByRole("button",{name:/立即下单/}).first()).toBeVisible();
    await page.screenshot({path:"temp/evidence/shop-"+width+".png"});
    await fits();
    expect(errors).toEqual([]);
    console.log("PASS "+width+" owner overview, 7/30-day profits, review filter, source evidence, slow balance isolation");
    await page.close();
  }
}finally{await browser.close();}
