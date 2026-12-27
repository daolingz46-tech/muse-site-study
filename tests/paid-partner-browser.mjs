import { chromium, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

const browser = await chromium.launch({channel:"msedge",headless:true});
const base = "https://musetoken.store";
try {
  for (const width of [390,1280]) {
    const page = await browser.newPage({viewport:{width,height:940},serviceWorkers:"block"});
    page.setDefaultTimeout(6500);
    let reservation, order, payload, state = "pending", creates = 0, failLookup = false;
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
      if(path==="/api/partner-earnings") return route.fulfill({json:{items:[
        {key:"museWarranty",name:"Muse AI 新号",priceCents:800,shares:{"partner-basic":200,"partner-pro":300,"partner-max":400,"api-basic":225,"api-pro":325,"api-max":425}},
        {key:"another",name:"示例商品",priceCents:1600,shares:{"partner-basic":400,"partner-pro":600,"partner-max":800,"api-basic":450,"api-pro":650,"api-max":850}},
      ]}});
      if(path==="/api/partner-reservations"){
        reservation=request.postDataJSON();
        return route.fulfill({json:{ok:true}});
      }
      if(path==="/api/vibe-pay/product"){
        return route.fulfill({json:{products:{
          "partner-basic":{enabled:false,priceCents:990},
          "partner-pro":{enabled:true,priceCents:5990},
          "partner-max":{enabled:true,priceCents:9900},
        }}});
      }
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
    await expect(page.getByRole("button",{name:/申请 API 接入/})).toHaveCount(0);
    await expect(page.locator(".tier")).toHaveCount(6);
    await expect(page.locator(".tier .btn:disabled")).toHaveCount(0);
    await expect(page.locator(".tier b")).toHaveText(["40%","60%","80%","45%","65%","85%"]);
    await expect(page.locator(".tier .btn span:first-child")).toHaveText(["¥19.90","¥59.90","¥99.00","¥26","¥78","¥129"]);
    await expect(page.locator(".api-plans .btn span:last-child")).toHaveText(Array(3).fill("免费预约"));
    await expect(page.locator('[data-tier="partner-basic"]')).toContainText("开通标准版");
    await expect(page.locator(".earnings").first()).toContainText("¥2.00");
    await expect(page.locator(".api-plans .earnings").first()).toContainText("¥5.75");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.waitForTimeout(1100);
    await page.screenshot({path:"temp/partner-"+width+".png",fullPage:true});
    await page.getByRole("button",{name:"试算佣金"}).click();
    await expect(page.locator("output div")).toHaveText(["标准 40%　¥2.00","高级 60%　¥3.00","旗舰 80%　¥4.00"]);
    await page.locator(".close").click();
    await page.getByRole("button",{name:"试算 API 分成"}).click();
    await expect(page.locator("output div")).toHaveText(["标准 45%　¥2.25","高级 65%　¥3.25","旗舰 85%　¥4.25"]);
    await page.locator(".close").click();
    await page.locator(".product-picker select").first().selectOption("another");
    await expect(page.locator(".api-plans .retail")).toHaveText("售价 ¥16.00");
    await expect(page.locator(".api-plans .earnings").first()).toContainText("¥11.50");
    await page.locator('[data-tier="api-pro"]').click();
    await page.getByLabel("怎么称呼你").fill("小林");
    await page.getByLabel("店铺名称或网址").fill("测试店铺");
    await page.getByLabel("联系邮箱").fill("reserve@example.com");
    await page.getByRole("button",{name:"确认免费预约"}).click();
    await expect(page.locator("#title")).toHaveText("已预约");
    expect(reservation.planId).toBe("api-pro");
    expect(creates).toBe(0);
    await page.locator(".close").click();
    await expect(page.locator('[data-tier="api-pro"]')).toContainText("已预约");
    for (const tier of ["basic","max","pro"]) {
      await page.locator('[data-tier="partner-'+tier+'"]').click();
      await expect(page.locator("dialog form")).toBeVisible();
      if(tier!=="pro") await page.locator(".close").click();
    }
    await page.getByLabel("怎么称呼你").fill("小林");
    await page.getByLabel("推广渠道").selectOption("内容平台");
    await page.getByLabel("渠道名称或简介").fill("数码分享");
    await page.getByLabel("联系邮箱").fill("demo@example.com");
    await expect(page.getByRole("checkbox")).toHaveCount(0);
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
