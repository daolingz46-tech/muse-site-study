import {chromium,expect} from "@playwright/test";
import {existsSync} from "node:fs";

const base="https://musetoken.store";
const browser=await chromium.launch({channel:"msedge",headless:true});
try {
  if (process.env.CHECK_LIVE) {
    // Fetch the public catalogue only. All account and payment actions below are mocked.
    const context=await browser.newContext();
    const response=await context.request.get(base+"/api/vibe-pay/product");
    expect(response.ok()).toBe(true);
    const {products}=await response.json();
    for(const [key,cents] of Object.entries({
      "partner-pro":1990,"partner-max":4990,
      "upgrade-basic-pro":1990,"upgrade-basic-max":4990,"upgrade-pro-max":3000,
    })) {
      expect(products[key],key).toMatchObject({enabled:true,priceCents:cents,effectiveUnitPriceCents:cents});
    }
    await context.close();
  }
  for (const width of [390,1280]) {
    const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:"block"});
    const errors=[];
    let live;
    await page.routeWebSocket("**/api/admin/partner-events",ws=>{live=ws;});
    page.on("pageerror",err=>errors.push(err.message));
    const agentId="test", email="upgrade@example.com";
    let tier="partner-basic", pending, paid=false, creates=0, legacy=false;
    const profile=()=>({
      id:agentId,name:"测试代理",role:"partner",status:"active",hasLogin:true,referralCode:"a".repeat(32),
      emailBound:true,applicationEmail:email,orderCount:0,completedOrderCount:0,
      membership:{tier,rateBps:{"partner-basic":legacy?4000:2000,"partner-pro":4000,"partner-max":6500}[tier]},
      upgradePlans:["upgrade-basic-pro","upgrade-basic-max","upgrade-pro-max"].map(id=>({id,configured:true})),
      pendingUpgradeId:pending?.id,
    });
    await page.route("**/*",async route=>{
      const request=route.request(),url=new URL(request.url()),path=url.pathname;
      const reply=json=>route.fulfill({json});
      if(url.origin!==base) return route.abort();
      if(!path.startsWith("/api/")){
        if(process.env.CHECK_LIVE && request.method()==="GET") return route.continue();
        const file="out"+path+(path.endsWith("/")?"index.html":"");
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      if(path==="/api/skin") return reply({skin:"goat",revision:Date.now()});
      if(path==="/api/agent/me") return reply(profile());
      if(path==="/api/agent/orders") return reply({agentId,orders:[]});
      if(path==="/api/agent/balance") return reply({agentId,availableCents:0,pendingCents:0,reservedCents:0,paidCents:0,debtCents:0,reserveShortfallCents:0,hasHold:false});
      if(path==="/api/agent/withdrawals") return reply({agentId,withdrawals:[]});
      if(path==="/api/agent/upgrade"){
        const data=request.postDataJSON();
        expect(data.expectedAgentId).toBe(agentId);
        if(data.planId){
          expect(data.expectedUnitPriceCents).toBe({"upgrade-basic-pro":1990,"upgrade-basic-max":4990,"upgrade-pro-max":3000}[data.planId]);
          creates++;
          pending={id:"test-upgrade",planId:data.planId,amountCents:data.expectedUnitPriceCents,status:"pending",
            expiresAt:Date.now()+900000,vibePay:{purchaseUrl:"alipays://mock"}};
        } else expect(data.orderId).toBe(pending.id);
        if(paid){
          tier="partner-pro";
          const done={...pending,status:"complete"};
          pending=undefined;
          return reply(done);
        }
        return reply(pending);
      }
      if(path==="/api/admin/orders") return reply({orders:[],business:{todayCents:0,completed:0,total:0,revenueCents:0},count:{total:0},page:0,summary:{total:0,awaiting:0,processing:0,completed:0,revenueCents:0,todayCents:0}});
      if(path==="/api/admin/visits") return reply({summary:{total:0,today:0,last7Days:0},recent:[]});
      if(path==="/api/admin/catalog") return reply({products:[],otherBatches:[]});
      if(path==="/api/admin/tutorial") return reply({title:"教程",blocks:[],updatedAt:null});
      if(path==="/api/admin/withdrawal-count") return reply({count:0,applications:0});
      if(path==="/api/admin/agents") return reply({canDelete:true,agents:[profile()],rules:[],rates:[],members:[],products:[]});
      return reply({ok:true,count:0});
    });
    await page.goto(base+"/agent/");
    await page.getByRole("link",{name:"升级合伙人"}).click({timeout:10000});
    await expect(page.locator(".agent-welcome")).toContainText("标准合伙人");
    await expect(page.locator("#agent-upgrade button")).toHaveText(["补差 ¥19.9 升级","补差 ¥49.9 升级"]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button",{name:"补差 ¥19.9 升级"}).click();
    const qr=page.locator(".agent-upgrade-pay img");
    await expect(qr).toHaveAttribute("src",/^data:image/);
    await page.getByRole("button",{name:"返回升级选项"}).click();
    await expect(page.locator(".agent-upgrade-pay")).toHaveCount(0);
    await expect(page.getByRole("button",{name:"补差 ¥19.9 升级"})).toBeVisible();
    await page.reload();
    await expect(qr).toHaveAttribute("src",/^data:image/);
    expect(creates).toBe(1);
    const start=Date.now();
    paid=true;
    await page.waitForFunction(()=>document.querySelector(".agent-welcome")?.textContent.includes("高级合伙人"),null,{timeout:1000});
    console.log("upgrade view",Date.now()-start,"ms");
    await expect(page.locator(".agent-welcome")).toContainText("高级合伙人");
    await expect(page.locator("#agent-upgrade button")).toHaveText(["补差 ¥30 升级"]);
    await expect(qr).toHaveCount(0);
    expect(page.url()).toBe(base+"/agent/?view=agent-upgrade");
    // A legacy standard member already has 40%. Never charge for an equal rate.
    legacy=true;
    tier="partner-basic";
    await page.reload();
    await expect(page.locator(".agent-welcome")).toContainText("40%");
    await expect(page.locator("#agent-upgrade button")).toHaveText(["补差 ¥49.9 升级"]);
    tier="partner-max";
    await page.reload();
    await expect(page.locator(".agent-welcome")).toContainText("高级旗舰",{timeout:15000});
    await expect(page.locator(".upgrade-link")).toHaveCount(0);
    await page.goto(base+"/admin/agents/");
    await expect(page.locator(".paid-tier-badge")).toHaveText("高级旗舰 · 65%");
    await expect(page.locator(".wb-agent-card").first()).toContainText(email);
    await expect.poll(()=>Boolean(live)).toBe(true);
    for(const [event,notice] of [["reservation","预约"],["activated","权益已生效"],["upgraded","升级成功"]]){
      const start=Date.now();
      live.send(event);
      await page.waitForFunction(text=>document.querySelector(".wb-alert")?.textContent.includes(text),notice,{timeout:1000});
      console.log("admin",event,Date.now()-start,"ms");
    }
    expect(errors).toEqual([]);
    console.log("PASS",width);
    await page.close();
  }
} finally {await browser.close();}
