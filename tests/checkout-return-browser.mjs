import {chromium,expect} from "@playwright/test";
import {resolve,sep} from "node:path";
import {existsSync} from "node:fs";
import {randomUUID} from "node:crypto";
// CHECK_LIVE permits public assets only. Never send order, payment or analytics requests.
const live=process.env.CHECK_LIVE==="1";
const base="https://musetoken.store";
const browser=await chromium.launch({channel:"msedge",headless:true});
async function shop(path="/",width=390,options={}){
 const page=await browser.newPage({viewport:{width,height:860},serviceWorkers:'block',reducedMotion:'reduce'});
 page.setDefaultTimeout(live?35000:7500);
 await page.addInitScript(()=>{
   Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.mockCopy=text}}});
 });
 const errors=[],posts=[],lookups=[];
 const state={hold:null,holdLookup:null,fail:false,orders:new Map()};
 page.on('pageerror',e=>errors.push(e.name));
 if(options.noStorage)await page.addInitScript(()=>{Object.defineProperty(window,"localStorage",{get(){throw Error("disabled")}})});
 await page.route('**/*', async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.origin!==base)return route.abort();
   if(!p.startsWith('/api/')){
     if(!["GET","HEAD"].includes(req.method()))return route.abort();
     if(live)return route.continue();
     const file=resolve('out','.'+p+(p.endsWith('/')?'index.html':''));
     if(!file.startsWith(resolve('out')+sep)||!existsSync(file)) return route.abort();
     return route.fulfill({path:file});
   }
   if(p==='/api/orders'){
     const body=req.postDataJSON();
     posts.push(body);
     const id='M'+randomUUID().replaceAll('-','');
     const result={id,token:randomUUID().replaceAll('-','').repeat(2),code:"1234",product:body.product,planId:body.planId,title:"合成测试商品",
      amountCents:body.expectedUnitPriceCents,feeCents:0,quantity:body.quantity,method:body.method,email:body.email,
      status:"pending",createdAt:Date.now(),expiresAt:Date.now()+900000,qrImageUrl:"/api/payment-qr/"+body.method};
     if(state.hold)await state.hold.promise;
     if(state.fail)return route.fulfill({status:503,json:{message:"创建失败，请重试"}});
     state.orders.set(id,result);
     return route.fulfill({status:201,json:result});
   }
   if(p==='/api/orders/lookup'||p==='/api/orders/report'){
     const body=req.postDataJSON();lookups.push({forced:!!body.forceVerify});
     const order=state.orders.get(body.id);
     if(state.holdLookup)await state.holdLookup.promise;
     return order&&order.token===body.token?route.fulfill({json:order}):route.fulfill({status:404,json:{message:"订单不存在"}});
   }
   if(p.startsWith('/api/payment-qr/'))return route.fulfill({path:"out/sites/muse/store-logo.png"});
   const data={
     "/api/catalog/custom":{items:[],prices:{},holds:{},giftRemaining:10},
     "/api/catalog/sales":{counts:{}},"/api/availability":{stock:{}},
     "/api/vibe-pay/product":{configured:false,enabled:false,productKey:"",outProductId:""},
     "/api/skin":{skin:"goat",revision:Date.now()}
   };
   return route.fulfill({json:data[p]||{ok:true}});
 });
 await page.goto(base+path,{waitUntil:"domcontentloaded",timeout:live?45000:10000});
 const dialog=page.locator(".muse-buy[open]");
 async function create(email="qa@example.com"){
   await page.getByRole("button",{name:/立即下单/}).first().click();
   await dialog.getByLabel("收件邮箱").fill(email);
   await dialog.getByRole("checkbox").check();
   await dialog.getByRole("button",{name:"确认订单"}).click();
   await dialog.getByRole("checkbox").check();
   await dialog.getByRole("button",{name:/继续下单/}).click();
 }
 return {page,dialog,errors,posts,lookups,state,create};
}

const path="/account/?utm_source=demo";
const closePayment=dialog=>dialog.getByRole('button',{name:"关闭付款窗口"});
const closeNotice=dialog=>dialog.getByRole('button',{name:"关闭下单窗口"});
async function verifyAddress(page,order,open,historyLength,backup=false){
  // Never print a receipt or a full browser state in failure logs.
  const safe=await page.evaluate(({order,path,open,historyLength,backup})=>{
    const {state,length}=history;
    const tab=!!sessionStorage.getItem('muse-active-receipt');
    return location.pathname+location.search+location.hash===path &&
      (!historyLength||length===historyLength) && tab===backup &&
      (open?state?.musePayment===order.id:!state?.musePayment) &&
      !JSON.stringify(state).includes(order.token);
  },{order,path,open,historyLength,backup});
  expect(safe,"current page, history, tab fallback and receipt privacy").toBe(true);
}
async function roundTrip(width,noStorage=false){
 const {page,dialog,errors,posts,lookups,state,create}=await shop(path,width,{noStorage});
 const length=await page.evaluate(()=>history.length);
 await create();
 await expect(closePayment(dialog)).toBeVisible();
 const [order]=state.orders.values();
 await verifyAddress(page,order,true,length,noStorage);
 const bounds=await closePayment(dialog).boundingBox();
 expect(bounds.width>=36&&bounds.height>=36&&bounds.x+bounds.width<=width).toBe(true);
 await dialog.getByRole("button",{name:"复制订单链接"}).click();
 expect(await page.evaluate(order=>window.mockCopy===location.origin+"/#order="+order.id+"&token="+order.token,order)).toBe(true);
 await page.reload({waitUntil:"domcontentloaded"});
 await expect(closePayment(dialog)).toBeVisible();
 await verifyAddress(page,order,true,length,noStorage);
 expect(lookups.length).toBeGreaterThan(0);
 if(width>=1000)await page.keyboard.press("Escape");
 else await closePayment(dialog).click();
 await expect(dialog).toHaveCount(0);
 await verifyAddress(page,order,false,length);
 await page.reload({waitUntil:"domcontentloaded"});
 await expect(page.getByRole("button",{name:/立即下单/}).first()).toBeEnabled();
 await expect(dialog).toHaveCount(0);
 await verifyAddress(page,order,false,length);
 // The customer's explicit receipt link must still work on a fresh browser.
 await page.evaluate(order=>{
   try{localStorage.removeItem("muse-order-receipts-v1")}catch{}
   location.hash="order="+order.id+"&token="+order.token;
 },order);
 await expect(closePayment(dialog)).toBeVisible();
 await verifyAddress(page,order,true,undefined,noStorage);
 await dialog.getByRole("button",{name:"返回商品"}).click();
 await expect(dialog).toHaveCount(0);
 await verifyAddress(page,order,false);
 // Restore the compact payment-provider return format, with a forced recheck.
 const tb=Buffer.from(order.token,"hex").toString("base64url");
 await page.evaluate(({id,tb})=>{location.hash="o="+id+"&tb="+tb},{id:order.id,tb});
 await expect(closePayment(dialog)).toBeVisible();
 await verifyAddress(page,order,true,undefined,noStorage);
 expect(lookups.filter(row=>row.forced)).toHaveLength(1);
 await closePayment(dialog).click();
 await expect(dialog).toHaveCount(0);
 await page.goBack({waitUntil:"commit"});
 await expect(dialog).toHaveCount(0);
 await verifyAddress(page,order,false);
 expect(posts.length).toBe(1);
 expect(errors).toEqual([]);
 await page.close();
 console.log("PASS receipt refresh, close, link and payment return",width,noStorage?"tab fallback":"saved receipt");
}
async function pending(mode){
 const {page,dialog,errors,state,posts,create}=await shop(path,375);
 state.hold=Promise.withResolvers();
 await create();
 await expect.poll(()=>posts.length).toBe(1);
 await closeNotice(dialog).click();
 await expect(dialog).toHaveCount(0);
 if(mode==="join")await create();
 if(mode==="different")await create("second@example.com");
 if(mode==="different")await expect.poll(()=>posts.length).toBe(2);
 state.hold.resolve();
 if(mode==="later"){
   await expect(page.getByText(/订单已保存，可在/)).toBeVisible();
   await expect(dialog).toHaveCount(0);
   await page.getByRole("button",{name:"邮箱查订单"}).first().click();
   await page.getByText(/继续去付款/).first().click();
 }
 await expect(closePayment(dialog)).toBeVisible();
 const order=Array.from(state.orders.values()).find(o=>o.email===(mode==="different"?"second@example.com":"qa@example.com"));
 await verifyAddress(page,order,true);
 expect(posts.length).toBe(mode==="different"?2:1);
 await closePayment(dialog).click();
 await expect(dialog).toHaveCount(0);
 await verifyAddress(page,order,false);
 expect(errors).toEqual([]);
 await page.close();
 console.log("PASS unfinished request",mode);
}
async function retry(){
 const {page,dialog,errors,state,posts,create}=await shop(path,390);
 state.fail=true;
 await create();
 await expect(dialog.getByText(/创建失败，请重试/)).toBeVisible();
 state.fail=false;
 await dialog.getByRole("button",{name:/继续下单/}).click();
 await expect(closePayment(dialog)).toBeVisible();
 expect(posts.length).toBe(2);
 expect(posts[0].requestId===posts[1].requestId).toBe(true);
 expect(errors).toEqual([]);
 await page.close();
 console.log("PASS retry reuses request ID");
}
async function abandonedRestore(){
 const {page,dialog,errors,state,lookups,create}=await shop(path,390);
 await create();
 await expect(closePayment(dialog)).toBeVisible();
 const count=lookups.length;
 state.holdLookup=Promise.withResolvers();
 await page.reload({waitUntil:"domcontentloaded"});
 await expect.poll(()=>lookups.length,{timeout:live?35000:7500}).toBeGreaterThan(count);
 await page.getByRole("button",{name:/立即下单/}).first().click();
 await expect(dialog.getByLabel("收件邮箱")).toBeVisible();
 const response=page.waitForResponse(r=>new URL(r.url()).pathname==="/api/orders/lookup");
 state.holdLookup.resolve();
 await (await response).finished();
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 await expect(dialog.getByLabel("收件邮箱")).toBeVisible();
 await verifyAddress(page,Array.from(state.orders.values())[0],false);
 expect(errors).toEqual([]);
 await page.close();
 console.log("PASS late restore cannot replace a new checkout");
}
try{
 await roundTrip(390);
 await roundTrip(1440);
 await roundTrip(320,true);
 await pending("later");
 await pending("join");
 await pending("different");
 await retry();
 await abandonedRestore();
}finally{await browser.close()}
