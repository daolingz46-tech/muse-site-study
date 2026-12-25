import {chromium,expect} from "@playwright/test";

const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  for(const role of ["partner","member"]) {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const requests=[],rules=[];
    const members=[{id:"member",name:"代理乙",status:"active",referralCode:"b".repeat(32)}];
    const product={productKey:"test",name:"测试商品",priceCents:9000};
    await page.route("**/api/**",route=>{
      const path=new URL(route.request().url()).pathname.split("/").at(-1);
      requests.push(path);
      const send=data=>route.fulfill({json:{agentId:role,...data}});
      if(path==="me")return send({id:role,name:role,role,referralCode:"a".repeat(32)});
      if(path==="support"){
        const input=route.request().postDataJSON();
        expect(input.expectedAgentId).toBe(role);
        expect(input.wechat).toBe("test_user");
        expect(input.qq).toBe("1234567");
        expect(input.qr.startsWith("/9j/")).toBe(true);
        return send({...input,qrKey:"test"});
      }
      if(path==="team"){
        if(route.request().method()==="POST"){
          const input=route.request().postDataJSON();
          if(input.action==="create"){
            expect(input.password.length).toBeGreaterThanOrEqual(12);
            members.push({id:"new",name:input.name,status:"active",referralCode:"c".repeat(32)});
            return send({id:"new"});
          }
          if(input.action==="resetPassword")return send({ok:true});
          rules.splice(0,rules.length,...(input.productKeys ?? [input.productKey]).map(productKey=>({...input,productKey})));
          return send({ok:true});
        }
        return send({members,rules,products:[product,...Array.from({length:12},(_,i)=>({...product,productKey:"demo"+i,name:"演示商品"+i}))]});
      }
      if(path==="estimates")return send({items:[{productKey:"test",priceCents:9000,cents:role==="member"?569:1138,source:"quote",rule:{mode:"percent",value:role==="member"?5000:6000}}]});
      if(path==="prices")return send({items:[{...product,category:"测试",...(role==="member"?{splitBps:5000}:{rateBps:6000}),commissionCents:null}]});
      if(path==="orders")return send({orders:[{title:"测试商品",status:"complete",code:"test",createdAt:Date.now(),commissionState:"matured",ruleVersion:1,splitMode:"percent",splitValue:5000,
        ...role==="member"?{commissionCents:569}:{commissionCents:1138,memberId:"member",memberName:"代理乙",memberCents:569}}]});
      if(path==="balance")return send({hasHold:false,availableCents:0,pendingCents:0,reservedCents:0,paidCents:0,debtCents:0,reserveShortfallCents:0});
      return send({withdrawals:[]});
    });
    await page.goto("http://127.0.0.1:18935/agent/");
    await expect(page.locator("#agent-orders")).toContainText("5.69");
    await page.getByRole("link",{name:"推广链接"}).click();
    const support=page.locator(".support-settings");
    await support.locator("summary").click();
    await support.getByLabel("微信号").fill("test_user");
    await support.getByLabel("QQ 号").fill("1234567");
    const picture=await page.screenshot({clip:{x:0,y:0,width:100,height:100}});
    await support.locator("input[type=file]").setInputFiles({name:"demo.png",mimeType:"image/png",buffer:picture});
    await expect(support.locator("img")).toBeVisible();
    await support.getByText("保存联系方式").click();
    await expect(support).toContainText("售后联系方式已保存");
    await page.getByRole("link",{name:"最近订单"}).click();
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
      const first=page.locator(".team-summary").first();
      await expect(first).toContainText("自己留 ¥11.38");
      await first.getByRole("button").click();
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
      await form.getByRole("button",{name:"保存"}).click();
      await expect(first).toContainText("5.00");
      await first.getByRole("button").click();
      await form.locator("select").selectOption("percent");
      await form.locator("input").fill("50");
      await expect(form.locator(".agent-earnings")).toContainText("自己留¥5.69");
      await form.getByRole("button",{name:"保存"}).click();
      await expect(first).toContainText("50%");
      expect(rules[0].value).toBe(5000);
      const bulk=page.getByLabel("全部商品分佣比例");
      await bulk.fill("25");
      await expect(first).toContainText("自己留 ¥8.53");
      page.once("dialog",d=>d.dismiss());
      await page.getByText("应用到全部 13 款").click();
      expect(rules.length).toBe(1);
      page.once("dialog",d=>d.accept());
      await page.getByText("应用到全部 13 款").click();
      await expect(bulk).toHaveValue("");
      expect(rules.length).toBe(13);
      await expect(first).toContainText("已设 25%");
      await page.getByRole("link",{name:"商品佣金"}).click();
      const catalog=page.locator("#agent-catalog");
      await expect(catalog.locator(".agent-estimate")).toContainText("11.38");
      await catalog.getByLabel("推广来源").selectOption("member");
      await expect(catalog.locator(".catalog-share")).toContainText("2.85");
      await expect(catalog.locator(".agent-estimate")).toContainText("8.53");
      await expect(catalog).toContainText("总佣金的 25%");
      await page.getByRole("link",{name:"二级代理"}).click();
      await page.getByText("＋ 新建代理").click();
      await page.getByLabel("二级代理名称").fill("代理丙");
      await page.getByText("创建二级账号").click();
      await expect(page.getByText("复制后台、账号和密码")).toBeVisible();
      await page.locator(".team-roster").getByText("代理乙").click();
      await expect(page.locator(".team-issued")).toHaveCount(0);
      page.once("dialog",d=>d.accept());
      await page.getByText("重置密码").click();
      await page.getByText("我已保存，隐藏密码").click();
      await expect(page.locator(".team-issued")).toHaveCount(0);
    }
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:844});
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await page.close();
  }
  console.log("PASS partner and member dashboards");
} finally {await browser.close();}
