// Run after a static build. Serve only the local export and simulated responses.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel:"chrome" });
try {
  for (const width of [375,1280]) {
    const page=await browser.newPage({viewport:{width,height:840}});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    page.on("dialog", d=>d.accept());
    const items=[{id:"one",category:"GPT",title:"GPT Pro 样品",priceCents:65000,description:"说明",instructions:"交付",active:true}];
    const base={fulfillment:"manual",batches:[],sales:0};
    const pending=[];
    let slow=true;
    await page.route("**/*",route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      if (!path.startsWith("/api/")) {
        const file="out"+path+(path.endsWith("/")?"index.html":"");
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      const key=path.split("/").at(-1);
      if (key==="catalog-suppliers") {
        if (!slow) return route.fulfill({json:{items:[]}});
        pending.push(route);
        return;
      }
      if (key==="custom-products") {
        assert.equal(req.method(),"POST");
        const data=req.postDataJSON();
        if (data.id) Object.assign(items.find(p=>p.id===data.id),data);
        else items.push({...data,id:"new"});
        return route.fulfill({json:{ok:true}});
      }
      if (key==="catalog") {
        const products=[
          {...base,fulfillment:"leadxus",category:"GPT",title:"GPT Plus 样品",key:"topup",priceCents:12800},
          ...items.filter(p=>p.active).map(p=>({...base,key:"custom:"+p.id,editable:p,title:p.title,category:p.category,priceCents:p.priceCents})),
        ];
        return route.fulfill({json:{products,inactive:items.filter(p=>!p.active),otherBatches:[]}});
      }
      if (key==="orders") return route.fulfill({json:{orders:[],summary:{total:0,awaiting:0,processing:0,completed:0,revenueCents:0,todayCents:0},count:{total:0}}});
      if (key==="navigation") return route.fulfill({json:{tabs:["gpt","muse","gemini","mail","gmail"]}});
      if (key==="inventory") return route.fulfill({json:{available:0,gpt:[]}});
      return route.abort();
    });
    await page.goto("https://musetoken.store/admin/?view=goods");
    const button=name=>page.getByRole("button",{name,exact:true});
    const rows=page.locator("article.goods-line");
    const editor=page.locator("dialog.product-editor[open]");
    const input=name=>editor.locator('[name="'+name+'"]');
    await button("GPT").click();
    assert.equal(await rows.count(),2);
    const pro=rows.filter({hasText:"GPT Pro 样品"});
    assert.equal(await pro.count(),1);
    await pro.getByText("编辑 / 下架").click();
    assert.equal(await input("instructions").inputValue(),"交付");
    await input("price").fill("630.50");
    await button("保存修改").click();
    await pro.getByText("¥630.50").waitFor();
    assert.equal(pending.length,1);
    slow=false;
    await pending[0].fulfill({json:{items:[]}});
    await button("添加商品").click();
    await input("title").fill("新品");
    await input("category").fill("新分类");
    await input("description").fill("介绍");
    await input("price").fill("14.50");
    await button("保存并上架").click();
    await button("新分类").click();
    assert.equal(await rows.count(),1);
    await rows.getByText("编辑 / 下架").click();
    await button("保存并下架").click();
    await button("编辑 / 上架").waitFor();
    assert.equal(await rows.filter({hasText:"新品"}).count(),0);
    await button("编辑 / 上架").click();
    await button("保存并上架").click();
    await rows.getByText("新品").waitFor();
    assert.equal(await rows.count(),3);
    assert.ok(await page.locator(".goods-sheet").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await button("分类排序").click();
    await page.getByText("商城分类排序",{exact:true}).waitFor();
    assert.equal(await button("添加商品").count(),0);
    assert.equal(await page.getByText("GPT Pro 样品",{exact:true}).count(),0);
    assert.deepEqual(errors,[]);
    console.log(width,"catalog passed");
    await page.close();
  }
} finally {
  await browser.close();
}
