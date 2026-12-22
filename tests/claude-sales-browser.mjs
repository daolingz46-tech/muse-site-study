// Run against a static export, with all network traffic intercepted.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

const browser=await chromium.launch({channel:"chrome"});
try {
  for(const width of [375,1280,320,1091]){
    const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block"});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    const items=["Claude KYC 门户验证","Claude Pro 代充 · 1 个月"].map((title,i)=>({
      id:String(i),title,category:"Claude",priceCents:i?15900:9000,description:i?"店主通过邮件联系":"邮件发送验证入口链接"
    }));
    const holds={geminiPro3m:"soldOut"};
    const summary={total:0,awaiting:0,processing:0,completed:0,revenueCents:0,todayCents:0};
    await page.route("**/*",route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      if(!path.startsWith("/api/")){
        const file="out"+path+(path.endsWith("/")?"index.html":"");
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      if(path==="/api/admin/product-sale-state"){
        const {key,state}=req.postDataJSON();
        if(state==="normal") delete holds[key];
        else holds[key]=state;
        return route.fulfill({json:{key,state}});
      }
      const payload={
        custom:{items,holds},gemini:{supplierStock:"in_stock",earlyRemaining:88,unitPriceCents:4900},
        orders:{orders:[],summary,count:{total:0}},inventory:{available:0,gpt:[]},
        catalog:{products:[{key:"geminiPro3m",category:"Gemini",title:"Gemini Pro",priceCents:4900,
          saleState:holds.geminiPro3m??"normal",fulfillment:"manual",sales:0,batches:[]}],inactive:[],otherBatches:[]}
      };
      return route.fulfill({json:payload[path.split("/").at(-1)]??{}});
    });
    const check=async()=>{
      await page.waitForTimeout(350);
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),"overflow "+width);
    };
    const go=path=>page.goto("https://musetoken.store/"+path+"/");
    await go("claude");
    const buy=page.locator(".muse-offer:visible .muse-buy-action").first();
    await buy.waitFor();
    await check();
    assert.deepEqual(await page.locator(".muse-switch a").allTextContents(),["Muse","ChatGPT","Gemini","Claude","Mail","Gmail"]);
    assert.ok(await page.locator("#tab-claude img").evaluate(img=>img.naturalWidth>0));
    assert.ok(await page.locator(".muse-switch a").evaluateAll(nodes=>nodes.every(el=>el.scrollWidth<=el.clientWidth+1)),"nav overflow "+width);
    for(const [i,item] of items.entries()){
      if(i) await page.locator("#claude-section-1").click();
      await page.getByText(item.title,{exact:false}).last().waitFor();
      await check();
      await buy.click();
      await page.locator("form.muse-checkout-viewport").waitFor();
      assert.ok((await page.locator("form.muse-checkout-viewport").innerText()).includes("¥"+(item.priceCents/100).toFixed(2)));
      await page.getByRole("button",{name:"关闭下单窗口"}).click();
    }
    await page.locator("#tab-gemini").click();
    await page.getByRole("button",{name:/已售罄.*Gemini/}).waitFor();
    assert.ok(await buy.isDisabled());
    await go("admin");
    await page.getByRole("button",{name:"商品与库存",exact:true}).click();
    const select=page.getByRole("combobox",{name:"Gemini Pro 销售状态"});
    assert.equal(await select.inputValue(),"soldOut");
    for(const value of ["paused","normal"]){
      await select.selectOption(value);
      await check();
      assert.equal(await select.inputValue(),value);
    }
    await go("gemini");
    await page.getByRole("button",{name:/立即下单交付.*Gemini/}).waitFor();
    assert.ok(await buy.isEnabled());
    await page.close();
    console.log("OK",width);
  }
} finally { await browser.close(); }
