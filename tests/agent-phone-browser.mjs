import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,headless:true});
try {
  for (const role of ["agent","partner","member"]) {
    for (const alreadyBound of [true,false]) {
      const page=await browser.newPage({viewport: role==="partner" ? {width:1280,height:850} : {width:360,height:740}});
      page.setDefaultTimeout(5000);
      let logged=false, bound=alreadyBound, sends=0, prematureRequests=0;
      await page.route("**/*", async route=>{
        const path=new URL(route.request().url()).pathname;
        if (path.startsWith("/api/")) {
          const reply=json=>route.fulfill({json});
          if(path.endsWith("/login-mode"))return reply({sms:true});
          if(path.endsWith("/login"))logged=true;
          if(path.endsWith("/logout"))logged=false;
          if(path.endsWith("/me"))return logged?reply({id:"sample",role,referralCode:"1".repeat(32),name:"Test",bindingRequired:!bound,phoneBound:bound,smsEnabled:true}):route.fulfill({status:401,json:{message:"login"}});
          if(!bound && path.startsWith("/api/agent/") && !/\/(login|logout|phone-code|bind-phone)$/.test(path))prematureRequests++;
          if(path.endsWith("/orders"))return reply({agentId:"sample",orders:[]});
          if(path.endsWith("/balance"))return reply({agentId:"sample",hasHold:false,availableCents:0,pendingCents:0,reservedCents:0,paidCents:0,debtCents:0,reserveShortfallCents:0});
          if(path.endsWith("/withdrawals"))return reply({agentId:"sample",withdrawals:[]});
          if(path.endsWith("/phone-code"))sends++;
          if(path.endsWith("/bind-phone"))bound=true;
          return reply({ok:true});
        }
        const file="out"+path+(path.endsWith("/")?"index.html":"");
        if(existsSync(file)&&statSync(file).isFile())return route.fulfill({path:file});
        return route.abort();
      });
      await page.goto("https://store.test/agent/");
      const login=async()=>{
        await page.getByRole("button",{name:"账号密码",exact:true}).click();
        await page.fill("#agent-code","1".repeat(32));
        await page.fill("#agent-password","test-only-credential");
        await page.locator(".agent-login form button[type=submit]").click();

      };
      const dialog=page.getByRole("dialog",{name:"绑定手机号"});
      await login();
      if (!alreadyBound) {
        await dialog.waitFor();
        assert.equal(sends,0);
        assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
        assert.equal(await page.getByText("稍后绑定").count(),0);
        await page.keyboard.press("Escape");
        await dialog.waitFor();
        assert.equal(await page.locator(".agent-shell").count(),0);
        await page.reload();
        await dialog.waitFor();
        assert.equal(await page.locator(".agent-shell").count(),0);
        await dialog.getByText("退出登录",{exact:true}).click();
        await login();
        await dialog.waitFor();
        await dialog.locator("#agent-phone").fill("1"+"3".repeat(10));
        await dialog.locator("form").last().getByText("获取验证码",{exact:true}).click();
        await dialog.locator("#agent-otp").fill("123456");
        await dialog.locator("#agent-confirm-password").fill("test-only-credential");
        await dialog.getByText("确认绑定",{exact:true}).click();
        await page.getByText(/验证成功/).waitFor();
        assert.ok(bound && sends===1);
        await page.reload();
      }
      await page.getByText(/手机号已绑定/).waitFor();
      assert.equal(await page.locator(".agent-bind-dialog").count(),0);
      await page.locator(".agent-phone-settings").click();
      await page.getByRole("dialog",{name:"更换登录手机号"}).waitFor();
      await page.keyboard.press("Escape");
      await page.locator(".agent-bind-dialog").waitFor({state:"detached"});
      assert.equal(prematureRequests,0);
      console.log(role,alreadyBound?"bound":"unbound","OK");
      await page.close();
    }
  }
} finally {await browser.close();}
