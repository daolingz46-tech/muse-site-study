import {chromium,expect} from "@playwright/test";
const base="http://127.0.0.1:18935";
const browser=await chromium.launch({channel:"chrome",headless:true});
let tabs=["muse","gpt","mail","gmail","gemini"];
try {
  for(const width of [390,1440]) {
    const page=await browser.newPage({viewport:{width,height:844}});
    page.setDefaultTimeout(6000);
    await page.route("**/api/**",route=>{
      const url=new URL(route.request().url());
      const endpoint=url.pathname.split("/").at(-1);
      const payload=route.request().postDataJSON();
      if(endpoint==="navigation" && payload) tabs=payload.tabs;
      if(endpoint==="find") return route.fulfill({json:{kind:"summary",code:"1234",title:"测试商品",amountCents:9000,status:"complete"}});
      if(endpoint==="email"){
        expect(payload.email).toBe("sample@example.com");
        if(payload.action==="send") return route.fulfill({json:{id:"sample-id"}});
        if(payload.action==="end")return route.fulfill({json:{ok:true}});
        if(payload.action==="delivery"){
          expect(payload.access).toBe("sample-access");
          expect(payload.orderCode).toBe("1234");
          return route.fulfill({json:{messages:["仅供测试的发货内容"]}});
        }
        expect(payload).toMatchObject({action:"verify",id:"sample-id",code:"012345"});
      }
      const data={
        custom:{items:[],holds:{}},availability:{stock:{museOld:false}},email:{access:"sample-access",orders:[{quantity:2,title:"测试商品",code:"1234",createdAt:Date.now(),amountCents:1200,status:"complete"}]},
        navigation:{tabs},visits:{summary:{total:0,today:0,last7Days:0},recent:[]},tutorial:{title:"教程",blocks:[],updatedAt:null},"email-status":{configured:true},orders:{orders:[],count:{total:0},summary:{total:0,awaiting:0,processing:0,completed:0,revenueCents:0,todayCents:0}},
        inventory:{available:0,basicAvailable:0,gpt:[]},catalog:{products:[],otherBatches:[]},"custom-products":{items:[]},
      };
      return route.fulfill({json:data[endpoint]||{}});
    });
    await page.goto(base+"/admin/?view=goods");
    await page.getByRole("button",{name:"分类排序",exact:true}).click();
    await page.getByRole("button",{name:"GPT左移"}).click({timeout:6000});
    await page.getByText("保存顺序",{exact:true}).click();
    await expect(page.getByText(/刷新商城即可/)).toBeVisible();
    await page.goto(base+"/");
    await expect(page.locator(".muse-switch a").first()).toHaveAttribute("aria-label","ChatGPT");
    await expect(page.locator(".muse-switch a").first()).toHaveCSS("cursor","pointer");
    await expect(page.locator(".muse-subtabs a").first()).toHaveCSS("cursor","pointer");
    await expect(page.locator(".muse-offer").filter({hasText:"新号"})).toContainText("最多邀请 3 人，最高 30 亿 Token");
    const old=page.locator(".muse-offer").filter({hasText:"封号可补"});
    await expect(old).toContainText("最多邀请 30 人，最高 300 亿 Token");
    const soldOut=old.getByRole("button",{name:/售罄/});
    await expect(soldOut).toBeDisabled();
    await expect(soldOut).toHaveCSS("cursor","not-allowed");
    const card=page.locator(".muse-offer.is-limited");
    const checkout=page.locator("dialog.muse-buy[open]");
    await expect(card).toHaveCSS("cursor","default");
    for (const selector of [".muse-offer-brand",".muse-offer-details",".muse-offer-price"]) {
      await card.locator(selector).click();
      await expect(checkout).toHaveCount(0);
    }
    await card.click({position:{x:14,y:14}});
    await expect(checkout).toHaveCount(0);
    const buy=card.getByRole("button",{name:/立即下单/});
    await expect(buy).toHaveCSS("cursor","pointer");
    await buy.click();
    await expect(checkout).toContainText("310 亿 Token");
    await page.keyboard.press("Escape");
    await expect(checkout).toHaveCount(0);
    await page.getByRole("button",{name:/立即下单.*新号/}).press("Enter");
    await expect(checkout).toContainText("新号");
    await page.keyboard.press("Escape");
    await expect(checkout).toHaveCount(0);
    await page.locator("#tab-muse").press("Home");
    await expect(page.locator("#tab-gpt")).toHaveAttribute("aria-selected","true");
    await page.getByRole("button",{name:"邮箱查订单"}).click();
    await page.getByLabel("下单时填写的收件邮箱").fill("sample"+"@example.com");
    const form=page.locator(".email-history");
    await form.getByRole("button",{name:"获取邮箱验证码"}).click();
    await expect(page.locator(".email-results")).toHaveCount(0);
    await page.getByLabel("邮箱验证码").fill("012345");
    await form.getByRole("button",{name:"验证并查询订单"}).click();
    await expect(page.getByLabel("邮箱验证码")).toHaveCount(0);
    await expect(page.locator(".email-results")).toContainText("已完成");
    await expect(page.locator(".email-results")).toContainText("订单码 1234");
    await expect(page.getByText(/测试商品/)).toBeVisible();
    await expect(page.getByText("仅供测试的发货内容")).toHaveCount(0);
    await page.getByText("查看卡密与发货信息").click();
    await expect(page.getByText("仅供测试的发货内容")).toBeVisible();
    await page.getByText("结束查询").click();
    await expect(page.locator(".email-results")).toHaveCount(0);
    await page.getByText("用订单码或订单编号查询").click();
    await page.locator("#muse-order-number").fill("M"+"a".repeat(32));
    await page.locator(".history-alt .muse-order-lookup button").click();
    await expect(page.locator(".muse-token-notice").filter({hasText:"验证下单邮箱"})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    tabs=["muse","gpt","mail","gmail","gemini"];
    await page.close();
  }
  console.log("PASS email history and navigation on mobile and desktop");
} finally {await browser.close();}
