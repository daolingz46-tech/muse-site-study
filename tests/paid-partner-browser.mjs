import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

const browser = await chromium.launch({channel:"msedge",headless:true});
const base = "https://musetoken.store";
try {
  for (const width of [390,1280]) {
    const page = await browser.newPage({viewport:{width,height:940},serviceWorkers:"block"});
    page.setDefaultTimeout(6500);
    let order, payload, paid = false;
    const errors = [];
    page.on("pageerror", e=>errors.push(e.message));
    await page.route("**/*",async route=>{
      const request = route.request(), url = new URL(request.url()), path = url.pathname;
      if(url.origin!==base) return route.abort();
      if(!path.startsWith("/api/")){
        const file = "out"+path+(path.endsWith("/")?"index.html":"");
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      if(path==="/api/orders"){
        payload = request.postDataJSON();
        const now = Date.now();
        order = {id:"M"+randomUUID().replaceAll("-",""),token:randomUUID().replaceAll("-","").repeat(2),
          code:"6789",product:"partner",quantity:1,email:payload.email,method:"alipay",title:"高级合伙人 · 永久有效",
          amountCents:5990,feeCents:0,createdAt:now,expiresAt:now+900000,status:"pending",
          vibePay:{checkedAt:now,decision:"PURCHASE_REQUIRED",outProductId:"mock",purchaseQrCode:"mock-checkout"}};
        return route.fulfill({status:201,json:order});
      }
      if(path==="/api/orders/lookup") return route.fulfill({json:paid?{...order,status:"complete"}:order});
      return route.fulfill({json:{}});
    });
    await page.goto(base+"/partner/");
    await expect(page.locator(".tier")).toHaveCount(3);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.waitForTimeout(1500);
    await page.screenshot({path:"temp/partner-"+width+".png"});
    await page.getByRole("button",{name:"试算佣金"}).click();
    await expect(page.locator("output div")).toHaveText(["标准 40%　¥2.00","高级 60%　¥3.00","旗舰 80%　¥4.00"]);
    await page.locator(".close").click();
    for (const tier of ["basic","max","pro"]) {
      await page.locator('[data-tier="partner-'+tier+'"]').click();
      await expect(page.locator("dialog form")).toBeVisible();
      if(tier!=="pro") await page.locator(".close").click();
    }
    await page.getByLabel("开通邮箱").fill("demo@example.com");
    await page.getByRole("checkbox").check();
    await page.getByRole("button",{name:/支付宝支付/}).click();
    await expect(page.locator(".muse-payment-summary")).toContainText("59.90",{timeout:10000});
    expect(payload.planId).toBe("partner-pro");
    expect(payload.expectedUnitPriceCents).toBe(5990);
    paid=true;
    await expect(page.getByRole("link",{name:/登录合伙人工作台/})).toBeAttached({timeout:14000});
    expect(errors).toEqual([]);
    await page.close();
    console.log("PASS",width);
  }
} finally {await browser.close();}
