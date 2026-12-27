import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

const browser = await chromium.launch({channel:"msedge",headless:true});
const base = "https://musetoken.store";
try {
  for (const width of [390,1280]) {
    const page = await browser.newPage({viewport:{width,height:940},serviceWorkers:"block"});
    page.setDefaultTimeout(6500);
    let order, payload, state = "pending", creates = 0, failLookup = false;
    const errors = [];
    page.on("pageerror", e=>errors.push(e.message));
    await page.route("**/*",async route=>{
      const request = route.request(), url = new URL(request.url()), path = url.pathname;
      if(url.origin!==base) return route.abort();
      if(!path.startsWith("/api/")){
        if (process.env.CHECK_LIVE && request.method()==="GET") return route.continue();
        const file = "out"+path+(path.endsWith("/")?"index.html":"");
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      if(path==="/api/skin") return route.fulfill({json:{skin:"goat",revision:Date.now()}});
      if(path==="/api/orders"){
        creates++;
        payload = request.postDataJSON();
        const now = Date.now();
        order = {id:"M"+randomUUID().replaceAll("-",""),token:randomUUID().replaceAll("-","").repeat(2),
          code:"6789",product:"partner",planId:payload.planId,quantity:1,email:payload.email,method:"alipay",title:"高级合伙人 · 永久有效",
          amountCents:5990,feeCents:0,createdAt:now,expiresAt:now+900000,status:"pending",
          vibePay:{checkedAt:now,decision:"PURCHASE_REQUIRED",outProductId:"mock",purchaseQrCode:"mock-checkout",purchaseUrl:"https://example.com/mock"}};
        return route.fulfill({status:201,json:order});
      }
      if(path==="/api/orders/lookup") {
        const ref=request.postDataJSON();
        expect(ref.id===order.id && ref.token===order.token).toBe(true);
        if(failLookup) {
          failLookup=false;
          return route.fulfill({status:503,json:{}});
        }
        return route.fulfill({json:{...order,status:state}});
      }
      return route.fulfill({json:{}});
    });
    await page.goto(base+"/partner/",{timeout:30000});
    await expect(page.locator("html")).toHaveAttribute("data-skin","goat");
    await expect(page.getByText("申请推广合作",{exact:false})).toHaveCount(0);
    for(const button of await page.locator(".tier .btn").all()){
      expect(await button.evaluate(el=>getComputedStyle(el).boxShadow.includes("inset"))).toBe(true);
    }
    await page.getByRole("button",{name:/申请 API 接入/}).click();
    await expect(page.getByLabel("店铺类型")).toBeVisible();
    await page.locator(".close").click();
    await expect(page.locator(".tier")).toHaveCount(3);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.waitForTimeout(1100);
    await page.screenshot({path:"temp/partner-"+width+".png"});
    await page.getByRole("button",{name:"试算佣金"}).click();
    await expect(page.locator("output div")).toHaveText(["标准 40%　¥2.00","高级 60%　¥3.00","旗舰 80%　¥4.00"]);
    await page.locator(".close").click();
    for (const tier of ["basic","max","pro"]) {
      await page.locator('[data-tier="partner-'+tier+'"]').click();
      await expect(page.locator("dialog form")).toBeVisible();
      if(tier!=="pro") await page.locator(".close").click();
    }
    await page.getByLabel("怎么称呼你").fill("小林");
    await page.getByLabel("推广渠道").selectOption("内容平台");
    await page.getByLabel("渠道名称或简介").fill("数码分享");
    await page.getByLabel("联系邮箱").fill("demo@example.com");
    await page.getByRole("checkbox").check();
    await page.screenshot({path:"temp/form-"+width+".png"});
    await page.getByRole("button",{name:/支付宝支付/}).click();
    await expect(page.locator(".pay-amount")).toHaveText("¥59.90");
    await expect(page.locator(".pay-qr img")).toHaveAttribute("src",/^data:image/);
    expect(page.url()).toBe(base+"/partner/");
    expect(payload.applicant).toBe("小林");
    expect(payload.channel).toBe("内容平台");
    expect(payload.intro).toBe("数码分享");
    await page.waitForTimeout(250);
    await page.screenshot({path:"temp/paying-"+width+".png"});
    expect(payload.planId).toBe("partner-pro");
    expect(payload.expectedUnitPriceCents).toBe(5990);
    await page.locator(".close").click();
    await page.locator('[data-tier="partner-pro"]').click();
    await expect(page.locator(".pay-qr")).toBeVisible();
    await page.reload({timeout:30000});
    await expect(page.locator(".pay-qr")).toBeVisible();
    failLookup = true;
    await page.locator(".verify").click();
    await expect(page.locator(".pay-view [role=status]")).toContainText("自动重试");
    state="processing";
    await page.locator(".verify").click();
    await expect(page.locator("#title")).toContainText("正在开通");
    await expect(page.locator(".pay-qr")).toBeHidden();
    state="complete";
    await expect(page.locator("#title")).toHaveText("已开通");
    await expect(page.locator(".tier [data-active]")).toHaveCount(1);
    await page.waitForTimeout(320);
    await page.screenshot({path:"temp/active-"+width+".png"});
    await page.locator(".close").click();
    await expect(page.locator('[data-tier="partner-pro"]')).toHaveText("已开通");
    await page.evaluate(hash=>{location.hash=hash},"o="+order.id+"&tb="+Buffer.from(order.token,"hex").toString("base64url"));
    await expect(page.locator("#title")).toHaveText("已开通");
    expect(page.url()).toBe(base+"/partner/");
    expect(creates).toBe(1);
    await expect(page.getByRole("link",{name:/登录合伙人工作台/})).toBeAttached({timeout:14000});
    await page.locator(".close").click();
    await page.reload({timeout:30000});
    await expect(page.locator('[data-tier="partner-pro"]')).toHaveText("已开通");
    await expect(page.locator("dialog")).toBeHidden();
    expect(errors).toEqual([]);
    await page.close();
    console.log("PASS",width);
  }
} finally {await browser.close();}
