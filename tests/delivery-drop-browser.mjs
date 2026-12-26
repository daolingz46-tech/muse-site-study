import {chromium,expect} from "@playwright/test";
import {existsSync} from "node:fs";
const browser=await chromium.launch({channel:"msedge"});
try {
  for(const width of [390,1280]){
    const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block"});
    page.on("pageerror",error=>console.error(error.message));
    const requests=[];
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    let sent, template=null, imageCount=0;
    await page.route("**/*",async route=>{
      const req=route.request(),path=new URL(req.url()).pathname;
      if(!path.startsWith("/api/")){
        const file="out"+path+(path.endsWith("/")?"index.html":"");
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      let json={};
      if(path.endsWith("/tutorial"))json={title:"测试",blocks:[],updatedAt:null};
      if(path.endsWith("/tutorial-image")){
        json={url:"https://store.test/api/tutorial-images/"+(++imageCount)};
      }
      if(path.endsWith("/manual-template")){
        if(req.method()==="POST"){
          const body=req.postDataJSON();
          template=body.action==="delete"?null:{...body,updatedAt:Date.now()};
        }
        json={template};
      }
      if(path.endsWith("/plus-stock")){
        json={enabled:1,available:3,reserved:1,used:0,items:[{id:5,cost:300,createdAt:Date.now()}]};
      }
      if(path.endsWith("/orders")){
        const summary={total:1,awaiting:0,processing:1,completed:0,revenueCents:1500,todayCents:1500};
        json={orders:[{id:"mock-order",code:"0123",product:"gpt",supplierPlan:width===1280?"vietnamPlus30":null,title:"测试",amountCents:1500,target:"buyer@example.test",method:"alipay",status:"processing",paidAt:Date.now(),createdAt:Date.now()}],count:{total:1},page:0,summary,business:summary};
      }
      if(path.endsWith("/delivery-files")){await gate;json={files:[]}}
      if(path.endsWith("/delivery-file/start")){
        const info=JSON.parse(decodeURIComponent(req.headers()["x-delivery-file"]));
        expect(info.orderId).toBe("mock-order");
        requests.push(info.name);
        await gate;
        json={id:info.name,chunkBytes:1000000};
      }
      if(path.endsWith("/send-delivery")){sent=req.postDataJSON();json={ok:true}}
      return route.fulfill({json});
    });
    await page.goto("https://store.test/admin/");
    page.setDefaultTimeout(5000);
    await page.locator(".owner-nav button").nth(1).click();
    const panel=page.locator(".wb-plus-stock");
    await panel.locator("summary").click();
    await panel.getByLabel("入库份数").fill("1");
    await panel.getByLabel("单份成本（元）").fill("3");
    await panel.getByText("批量入库").click();
    await expect(panel.getByText(/入库完成/)).toBeVisible();
    await page.locator(".owner-nav button").nth(3).click();
    await page.getByRole("button",{name:"发货教程"}).click();
    const editor=page.locator(".wb-template-settings");
    await editor.getByText("创建模板").click();
    await editor.locator("textarea").first().fill("测试公开说明");
    const area=editor.locator("textarea").first();
    expect((await area.boundingBox()).height).toBeGreaterThanOrEqual(270);
    await area.evaluate(el=>{
      const dataTransfer=new DataTransfer();
      for(const name of ["1.png","2.png"]) dataTransfer.items.add(new File(["mock"],name,{type:"image/png"}));
      el.dispatchEvent(new DragEvent("drop",{dataTransfer,bubbles:true,cancelable:true}));
    });
    await expect(editor.locator(".wb-tutorial-block img")).toHaveCount(2);
    await expect(area).toHaveValue("测试公开说明");
    await editor.getByText("保存模板").click();
    await editor.getByText("停用模板").click();
    await editor.getByText("启用模板").click();
    await expect(editor.getByText("已启用")).toBeVisible();
    await page.locator(".owner-nav button").first().click();
    await page.getByRole("button",{name:"手动发货",exact:true}).first().click();
    const dialog=page.locator(".wb-mail-dialog");
    await dialog.locator("textarea").first().fill("test");
    const selector=dialog.locator(".wb-quick-guide select");
    if(width===1280){
      await expect(selector).toHaveValue("manual");
      await expect(dialog.getByText(/P00005/)).toBeVisible();
      await dialog.getByLabel("本单代充总成本（元）").fill("7.50");
      await expect(dialog.getByText(/采购总成本/)).toContainText("10.5");
      await selector.selectOption("");
    }
    await expect(selector).toHaveValue("");
    await selector.selectOption("manual");
    await expect(dialog.getByText("测试公开说明")).toBeVisible();
    await expect(dialog.locator("textarea").first()).toHaveValue("test");
    const drop=dialog.locator(".wb-drop-files");
    await expect(drop).toBeVisible();
    await drop.evaluate(el=>{
      const dataTransfer=new DataTransfer();
      for(const name of ["图一.png","图二.png"])dataTransfer.items.add(new File(["png"],name,{type:"image/png"}));
      el.dispatchEvent(new DragEvent("drop",{dataTransfer,bubbles:true,cancelable:true}));
    });
    await expect(dialog.locator(".wb-upload-preview")).toHaveCount(2);
    await expect.poll(()=>requests.length).toBe(2);
    await expect(dialog.locator(".wb-mail-submit")).toBeDisabled();
    release();
    await expect(dialog.locator(".wb-file-row")).toHaveCount(2);
    await dialog.locator("textarea").first().evaluate(el=>{
      const clipboardData=new DataTransfer();
      clipboardData.items.add(new File(["png"],"粘贴.png",{type:"image/png"}));
      el.dispatchEvent(new ClipboardEvent("paste",{clipboardData,bubbles:true,cancelable:true}));
    });
    await expect(dialog.locator(".wb-file-row")).toHaveCount(3);
    await dialog.locator('input[type=file]').setInputFiles({name:"选取.png",mimeType:"image/png",buffer:Buffer.from("png")});
    await expect(dialog.locator(".wb-file-row")).toHaveCount(4);
    await dialog.locator(".wb-mail-submit").click();
    await expect.poll(()=>sent?.fileIds).toEqual(["图一.png","图二.png","粘贴.png","选取.png"]);
    if(width===1280){
      expect(sent.extraCost).toBe(750);
      expect(sent.stockIds).toBe("5");
    }
    expect(sent.templateVersion).toBe(template.updatedAt);
    console.log(width,"OK");
    await page.close();
  }
} finally {await browser.close()}
