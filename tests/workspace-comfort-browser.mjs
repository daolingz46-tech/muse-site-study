// Run after building the static export. All requests are intercepted locally.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

const browser=await chromium.launch({channel:"chrome"});
try {
  for(const width of [320,375,768,1024,1280]){
    const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:"block"});
    page.setDefaultTimeout(4500);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    const account={id:"demo",name:"青禾",role:"partner",referralCode:"a".repeat(32),status:"active"};
    const items=["Muse AI 新号","GPT Plus 代充"].map((name,i)=>({name,category:i?"GPT":"Muse",priceCents:i?12800:800,productKey:"p"+i,commissionCents:100}));
    const payouts=["pending","paid"].map((status,i)=>({id:String(i),agentId:account.id,agentName:account.name,status,amountCents:1000,requestedAt:Date.now(),payoutMethod:"wechat"}));
    const summary={total:0,awaiting:0,processing:0,completed:0,revenueCents:0,todayCents:0};
    const orders=Array.from({length:12},(_,i)=>({title:items[i%2].name,code:String(1000+i),status:"complete",commissionCents:100,commissionState:"matured",ruleVersion:1,createdAt:Date.now(),quantity:1,amountCents:800}));
    const products=items.map((p,i)=>({...p,key:p.productKey,title:p.name,fulfillment:"inventory",sales:0,batches:i?[1,2].map(n=>({product:"owner:p1",tradeNo:"batch-"+n,available:n,priced:0})):[],inventory:{available:i,priced:0,total:0}}));
    let failCatalog=false,failAnnouncement=true;
    await page.route("**/*",route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      if(!path.startsWith("/api/")){
        const file="out"+path+(path.endsWith("/")?"index.html":"");
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      const key=path.split("/").at(-1);
      const owner=path.startsWith("/api/admin/");
      if (key==="product-supply") {
        assert.deepEqual(req.postDataJSON(),{key:"p1",action:"all-batches",unitCents:420});
        return route.fulfill({json:{updated:3}});
      }
      if((key==="catalog" && failCatalog) || (key==="announcement" && failAnnouncement)) return route.fulfill({status:503,json:{}});
      const payload={
        me:account,team:{members:[],products:items,rules:[]},
        orders:owner?{orders:[],summary,count:{total:0}}:{orders},
        agents:{agents:[account,{...account,id:"two",name:"小松",status:"disabled"}],products:items,rules:[],members:[]},
        prices:{items},estimates:{items:items.map((p,i)=>({...p,cents:100,source:"fixed",stockStatus:i?"soldOut":"available"}))},
        balance:{availableCents:1234,pendingCents:0,reservedCents:0,paidCents:0,debtCents:0,reserveShortfallCents:0,hasHold:false},
        withdrawals:{withdrawals:[],page:0,hasMore:false},
        "owner-withdrawals":{withdrawals:payouts,page:0,hasMore:false},
        catalog:{products,inactive:[],otherBatches:[]},inventory:{available:0,gpt:[]},
        tutorial:{title:"教程样品",blocks:[],updatedAt:null},traffic:{rows:[],recent:[],unattributedOrders:0},visits:{summary:{today:0,last7Days:0,total:0},recent:[]}
      };
      return route.fulfill({json:{agentId:"demo",...payload[key]}});
    });
    const check=async name=>{
      await page.waitForTimeout(210);
      if(process.env.DESK_PREVIEW) await page.screenshot({path:"temp/"+name+width+".png"});
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),name+" overflow "+width);
    };
    const click=name=>page.getByRole("button",{name,exact:true}).click();
    const link=name=>page.getByRole("link",{name,exact:true}).click();
    await page.goto("https://musetoken.store/admin/");
    await page.locator(".owner-overview").waitFor();
    await check("orders");
    await click("商品与库存");
    await page.locator("article.goods-line").first().waitFor();
    await click("缺货或暂停 · 1");
    assert.equal(await page.locator("article.goods-line").count(),1);
    await click("清空筛选");
    await click("库存待补成本 · 1");
    await check("stock");
    await click("修改成本");
    const scope=page.getByLabel("修改范围");
    assert.match(await scope.locator('option[value="-2"]').textContent(),/全部库存批次 · 2 批 · 3 份/);
    await scope.selectOption("-2");
    await page.locator("dialog[open]").getByLabel("每份成本（元）").fill("4.20");
    await click("保存成本");
    await page.getByRole("status").filter({hasText:"已更新 3 份卡密的成本"}).waitFor();
    await check("bulk-cost");
    failCatalog=true;
    await click("刷新采购价");
    await page.getByText(/商品同步失败/).waitFor();
    assert.equal(await page.locator("article.goods-line").count(),1);
    await click("经营统计");
    await page.locator(".owner-traffic").waitFor();
    await check("stats");
    await click("设置与工具");
    failAnnouncement=false;
    await click("重新读取");
    await page.getByText("顶部全站公告栏",{exact:true}).waitFor();
    await click("邮件核对");
    await page.getByLabel("网页应用网址").fill("draft");
    await click("订单提醒");
    await check("settings");
    await click("邮件核对");
    assert.equal(await page.getByLabel("网页应用网址").inputValue(),"draft");
    await click("代理管理");
    await page.getByLabel("一级代理筛选").selectOption("disabled");
    assert.equal(await page.locator(".wb-agent-card").count(),1);
    await check("accounts");
    await link("商品佣金");
    await page.getByLabel("搜索佣金商品").fill("GPT");
    assert.equal(await page.locator(".wb-agent-rule").count(),1);
    await check("rules");
    await link("风险管理");
    await page.getByText("订单佣金风险管理",{exact:true}).waitFor();
    await check("risk");
    await link("提现审核");
    await page.getByLabel("本页状态").selectOption("pending");
    assert.equal(await page.locator(".wb-withdrawal-card").count(),1);
    await page.getByText(/1 笔 · 申请金额/).waitFor();
    await check("review");
    await page.goto("https://musetoken.store/agent/");
    await page.locator(".agent-order").first().waitFor();
    await check("history");
    await page.context().grantPermissions(["clipboard-write"],{origin:"https://musetoken.store"});
    await click("复制订单码 1000");
    await page.locator(".desk-order-code").filter({hasText:"已复制"}).waitFor();
    await page.context().setOffline(true);
    await page.locator(".desk-offline").waitFor();
    await page.context().setOffline(false);
    await page.locator(".desk-offline").waitFor({state:"hidden"});
    await page.getByLabel("搜索推广订单").fill("abcd");
    await click("清空筛选");
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    await click("回到顶部");
    await page.waitForFunction(()=>scrollY===0);
    await link("商品佣金");
    await page.locator(".agent-stock[data-stock=available]").first().waitFor();
    await page.getByLabel("销售状态筛选").selectOption("available");
    assert.equal(await page.locator(".catalog-list tbody tr").count(),1);
    await check("earnings");
    await link("佣金提现");
    await page.getByRole("button",{name:/全部填入/}).click();
    assert.equal(await page.locator("#withdraw-amount").inputValue(),"12.34");
    await page.locator(".agent-upload-box input").setInputFiles({name:"demo.png",mimeType:"image/png",buffer:Buffer.from("demo")});
    await page.getByText("微信",{exact:true}).last().click();
    assert.equal(await page.locator(".agent-upload-box input").evaluate(el=>el.files.length),0);
    await check("payout");
    account.role="member";
    await page.goto("https://musetoken.store/agent/?view=agent-orders");
    await page.locator(".agent-total").waitFor();
    assert.equal(await page.locator(".agent-nav a").count(),3);
    await check("member");
    await link("推广链接");
    await page.locator(".support-settings summary").click();
    await page.getByPlaceholder("选填").first().fill("demo");
    await link("最近订单");
    await link("推广链接");
    assert.equal(await page.getByPlaceholder("选填").first().inputValue(),"demo");
    await check("support");
    await page.close();
    console.log(width,"passed");
  }
} finally { await browser.close(); }
