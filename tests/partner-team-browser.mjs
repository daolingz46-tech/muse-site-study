import {chromium,expect} from "@playwright/test";

const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  for(const role of ["partner","member"]) {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const requests=[],rules=[];
    const product={productKey:"test",name:"测试商品",priceCents:9000};
    await page.route("**/api/**",route=>{
      const path=new URL(route.request().url()).pathname.split("/").at(-1);
      requests.push(path);
      const send=data=>route.fulfill({json:{agentId:role,...data}});
      if(path==="me")return send({id:role,name:role,role,referralCode:"a".repeat(32)});
      if(path==="team"){
        if(route.request().method()==="POST"){
          rules.splice(0,1,route.request().postDataJSON());
          return send({ok:true});
        }
        return send({members:[{id:"member",name:"代理乙",status:"active",referralCode:"b".repeat(32)}],rules,products:[product,...Array.from({length:12},(_,i)=>({...product,productKey:"demo"+i,name:"演示商品"+i}))]});
      }
      if(path==="estimates")return send({items:[{productKey:"test",priceCents:9000,cents:role==="member"?569:1138,source:"quote"}]});
      if(path==="prices")return send({items:[{...product,category:"测试",splitBps:5000,commissionCents:null}]});
      if(path==="orders")return send({orders:[{title:"测试商品",status:"complete",code:"test",createdAt:Date.now(),commissionState:"matured",ruleVersion:1,splitMode:"percent",splitValue:5000,
        ...role==="member"?{commissionCents:569}:{commissionCents:1138,memberId:"member",memberName:"代理乙",memberCents:569}}]});
      if(path==="balance")return send({hasHold:false,availableCents:0,pendingCents:0,reservedCents:0,paidCents:0,debtCents:0,reserveShortfallCents:0});
      return send({withdrawals:[]});
    });
    await page.goto("http://127.0.0.1:18935/agent/");
    await expect(page.locator("#agent-orders")).toContainText("5.69");
    if(role==="member"){
      await page.getByRole("link",{name:"商品佣金"}).click();
      await expect(page.locator("#agent-catalog")).toContainText("一级佣金的 50%");
      await expect(page.locator(".agent-estimate")).toContainText("5.69");
      await expect(page.locator("#agent-catalog")).not.toContainText("11.38");
      await expect(page.locator("#agent-team,#agent-settlement")).toHaveCount(0);
      expect(requests.filter(p=>["balance","withdrawals","team"].includes(p))).toEqual([]);
    }else{
      await page.getByLabel("推广来源").selectOption("member");
      await expect(page.locator(".agent-total")).toContainText("自己留¥5.69");
      await page.getByRole("link",{name:"二级代理"}).click();
      await expect(page).toHaveURL(/view=agent-team/);
      await page.reload();
      const form=page.locator(".team-rule").first();
      await expect(form.locator(".agent-earnings")).toContainText("11.38");
      await form.locator("input").fill("15");
      await expect(form.locator(".agent-warning")).toBeVisible();
      await form.locator("input").fill("5");
      await expect(form.locator(".agent-earnings")).toContainText("自己留¥6.38");
      await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));
      expect(await page.evaluate(()=>scrollY)).toBeGreaterThan(100);
      await expect(page.locator(".agent-nav")).toBeInViewport();
      await page.getByRole("link",{name:"最近订单"}).click();
      await expect(form).toBeHidden();
      await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
      await page.goBack();
      await expect(form.locator("input")).toHaveValue("5");
      await form.getByRole("button").click();
      await expect(form).toContainText("5.00");
      await form.locator("select").selectOption("percent");
      await form.locator("input").fill("50");
      await expect(form.locator(".agent-earnings")).toContainText("自己留¥5.69");
      await form.getByRole("button").click();
      await expect(form).toContainText("50%");
      expect(rules[0].value).toBe(5000);
    }
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:844});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await page.close();
  }
  console.log("PASS partner and member dashboards");
} finally {await browser.close();}
