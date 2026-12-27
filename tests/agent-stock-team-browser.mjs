// Run against the static export with simulated accounts only.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

const browser=await chromium.launch({channel:"chrome"});
try {
  for(const width of [375,1280]){
    const page=await browser.newPage({viewport:{width,height:840}});
    page.setDefaultTimeout(5000);
    const members=Array.from({length:5},(_,i)=>({id:String(i),name:"测试"+i,referralCode:String(i).repeat(32),status:"active"}));
    const product={productKey:"museAccount",priceCents:800,name:"样品",category:"GPT",commissionCents:100};
    const errors=[];
    let reads=0,rules=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("dialog",d=>d.accept());
    await page.route("**/*",route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      if(!path.startsWith("/api/")){
        const file="out"+path+(path.endsWith("/")?"index.html":"");
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      const key=path.split("/").at(-1);
      if(key==="team" && req.method()==="POST"){
        const input=req.postDataJSON();
        if(input.action==="create"){
          const member={id:"new",name:input.name,status:"active",referralCode:"b".repeat(32)};
          members.unshift(member);
          return route.fulfill({json:{id:member.id,member}});
        }
        if(input.action==="rule"){
          const {mode,value,memberId}=input;
          assert.equal(memberId,"new");
          rules=[{memberId,mode,value,productKey:product.productKey}];
          return route.fulfill({json:{ok:true,rules}});
        }
        assert.equal(input.memberId,"3");
        if(input.action==="remove") members.splice(3,1);
        else members[3].status=input.status;
        return route.fulfill({json:{ok:true}});
      }
      if(key==="team") reads++;
      if(key==="estimates") errors.push("unexpected estimates request");
      const payload={
        me:{id:"test",name:"示例",role:"partner",referralCode:"a".repeat(32)},
        team:{members,products:[{...product,stockStatus:"soldOut"}],rules},
        balance:{availableCents:0,pendingCents:0,reservedCents:0,paidCents:0,debtCents:0,reserveShortfallCents:0,hasHold:false},
        orders:{orders:[]},withdrawals:{withdrawals:[]},
        prices:{items:[{...product,stockStatus:"available",name:"GPT Plus"}]},
      };
      return route.fulfill({json:{agentId:"test",...payload[key]}});
    });
    await page.goto("https://musetoken.store/agent/?view=agent-team");
    const click=name=>page.getByRole("button",{name,exact:true}).click();
    await page.locator(".agent-stock[data-stock=soldOut]").first().waitFor();
    assert.equal(await page.locator(".agent-stock").first().textContent(),"已售罄");
    const search=page.getByRole("searchbox");
    await search.fill("找不到");
    assert.equal(await page.locator(".member-heading").count(),0);
    await search.fill("测试3");
    await click("停用代理");
    await page.getByText("重新启用",{exact:true}).waitFor();
    assert.equal(await page.getByText("复制推广链接",{exact:true}).count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await click("删除代理");
    await click("取消");
    assert.equal(members.length,5);
    await click("重新启用");
    await page.getByText("停用代理",{exact:true}).waitFor();
    await click("删除代理");
    await click("确认删除");
    await page.getByText(/已删除「测试3」/).waitFor();
    assert.equal(members.length,4);
    await click("＋ 新建代理");
    await page.getByLabel("二级代理名称").fill("新成员");
    await page.getByLabel("二级代理邮箱").fill("member@example.test");
    await click("创建二级账号");
    await page.getByText("新成员 · 分佣设置").waitFor();
    const bulk=page.getByLabel("全部商品分佣比例");
    await bulk.fill("35");
    await click("应用到全部 1 款");
    await page.locator(".team-current").filter({hasText:"35%"}).waitFor();
    assert.equal(await bulk.inputValue(),"35");
    await click("修改");
    const value=page.getByLabel("样品分配数值");
    await value.fill("40");
    await click("保存");
    await page.locator(".team-rule button[data-saved=true]").waitFor();
    assert.equal(await value.inputValue(),"40");
    await page.locator(".team-roster button").filter({hasText:"测试0"}).click();
    assert.equal(await bulk.inputValue(),"");
    await page.locator(".team-roster button").filter({hasText:"新成员"}).click();
    assert.equal(await bulk.inputValue(),"40");
    assert.equal(reads,1);
    await page.reload();
    await page.locator(".team-current").filter({hasText:"40%"}).waitFor();
    assert.equal(await bulk.inputValue(),"40");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.goto("https://musetoken.store/agent/?view=agent-catalog");
    const badge=page.locator("#agent-catalog .agent-stock").first();
    await badge.waitFor();
    assert.equal(await badge.textContent(),"正常销售");
    await page.getByLabel("销售状态筛选").selectOption("soldOut");
    assert.equal(await badge.count(),0);
    await page.getByLabel("销售状态筛选").selectOption("available");
    await badge.waitFor();
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width,"passed");
  }
} finally {await browser.close();}
