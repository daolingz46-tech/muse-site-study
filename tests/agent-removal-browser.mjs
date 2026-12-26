import {chromium,expect} from "@playwright/test";
import {existsSync} from "node:fs";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge"});
try {
  for(const width of [375,1280]){
    const page=await browser.newPage({viewport:{width,height:820},serviceWorkers:"block"});
    page.on("pageerror",error=>console.error(error.message.slice(0,120)));
    const agent={name:"测试代理",id:"mock",status:width===375?"active":"disabled",referralCode:"b".repeat(32)};
    let removed=false,confirmed=false;
    await page.route("**/*",async route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.startsWith("/api/")){
        let json={};
        if(path.endsWith("/orders"))json={orders:[],count:{total:0},page:0,business:{total:0,completed:0,revenueCents:0,todayCents:0},summary:{total:0,awaiting:0,processing:0,completed:0,revenueCents:0,todayCents:0}};
        if(path.endsWith("/agents"))json={canDelete:true,agents:removed?[]:[agent],members:[],rules:[],products:[]};
        if(path.endsWith("/agent-delete")){
          expect(confirmed).toBe(true);
          expect(route.request().postDataJSON()).toEqual({id:agent.id,status:agent.status,confirmed:true});
          removed=true;json={ok:true};
        }
        return route.fulfill({json});
      }
      const file="out"+path+(path.endsWith("/")?"index.html":"");
      return existsSync(file)?route.fulfill({path:file}):route.abort();
    });
    await page.goto("https://store.test/admin/?view=agent-list");
    const button=page.getByRole("button",{name:"删除代理 测试代理"});
    await expect(button).toBeVisible();
    expect((await button.boundingBox()).x+(await button.boundingBox()).width).toBeLessThanOrEqual(width);
    page.once("dialog",dialog=>dialog.dismiss());
    await button.click();
    expect(removed).toBe(false);
    page.once("dialog",async dialog=>{
      expect(dialog.message()).toContain("测试代理");
      confirmed=true;
      await dialog.accept();
    });
    await button.click();
    await expect(button).toHaveCount(0);
    expect(removed).toBe(true);
    console.log(width,agent.status,"OK");
    await page.close();
  }
} finally {await browser.close()}
