import {chromium,expect} from "@playwright/test";
const base="http://127.0.0.1:18935";
const browser=await chromium.launch({channel:"chrome",headless:true});
let tabs=["muse","gpt","mail","gmail","gemini"];
try {
  for(const width of [390,1440]) {
    const page=await browser.newPage({viewport:{width,height:844}});
    await page.route("**/api/**",route=>{
      const url=new URL(route.request().url());
      const endpoint=url.pathname.split("/").at(-1);
      const payload=route.request().postDataJSON();
      if(endpoint==="navigation" && payload) tabs=payload.tabs;
      const data={
        email:payload?.action==="send"?{id:"demo"}:{orders:[{id:"demo",title:"测试商品",code:"1234",createdAt:Date.now(),amountCents:1200,status:"complete"}]},
        navigation:{tabs},visits:{summary:{total:0,today:0,last7Days:0},recent:[]},tutorial:{title:"教程",blocks:[],updatedAt:null},"email-status":{configured:true},orders:{orders:[],count:{total:0},summary:{total:0,awaiting:0,processing:0,completed:0,revenueCents:0,todayCents:0}},
        inventory:{available:0,basicAvailable:0,gpt:[]},catalog:{products:[]},"custom-products":{items:[]},
      };
      return route.fulfill({json:data[endpoint]||{}});
    });
    await page.goto(base+"/admin/?view=goods");
    await page.getByRole("button",{name:"GPT左移"}).click({timeout:6000});
    await page.getByText("保存顺序",{exact:true}).click();
    await expect(page.getByText(/刷新商城即可/)).toBeVisible();
    await page.goto(base+"/");
    await expect(page.locator(".muse-switch a").first()).toHaveAttribute("aria-label","GPT");
    await page.getByRole("tab",{name:"Muse AI",exact:true}).press("Home");
    await expect(page.getByRole("tab",{name:"GPT",exact:true})).toHaveAttribute("aria-selected","true");
    await page.getByRole("button",{name:"邮箱查订单"}).click();
    await page.getByLabel("下单时填写的收件邮箱").fill("sample"+"@example.com");
    await page.getByText("获取邮箱验证码").click();
    await page.getByLabel("邮箱验证码",{exact:true}).fill("123456");
    await page.getByText("验证并查看订单").click();
    await expect(page.getByText(/测试商品/)).toBeVisible();
    await page.getByText("用订单码或订单编号查询").click();
    await expect(page.locator("#muse-order-number")).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    tabs=["muse","gpt","mail","gmail","gemini"];
    await page.close();
  }
  console.log("PASS email history and navigation on mobile and desktop");
} finally {await browser.close();}
