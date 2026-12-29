// Exercise the production UI, with every API call intercepted, including in CHECK_LIVE mode.
import { chromium, expect } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";

const base = "https://musetoken.store";
const live = Boolean(process.env.CHECK_LIVE);
const browser = await chromium.launch({channel: "msedge", headless: true});
mkdirSync("temp", {recursive:true});

async function shop(width, height, path, {motion = true, catalog = {}, skin = "goat", artwork = "normal"} = {}) {
  const phone = width <= 650;
  const page = await browser.newPage({
    viewport: {width, height}, serviceWorkers: "block", reducedMotion: motion ? "no-preference" : "reduce",
    ...(phone ? {isMobile:true, hasTouch:true, userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1"} : {}),
  });
  page.setDefaultTimeout(live ? 18000 : 7500);
  const errors = [], creates = [], access = [], orders = new Map(), reports = [], paymentImages = [];
  const state = {delay:0, fail:false, invalid:false, lookupError:false, accessFailure:false, badResponse:false, qrError:false, sheets:0};
  if (artwork === "metered") await page.addInitScript(() => {
    Object.defineProperty(navigator,"connection",{value:{saveData:true}});
  });
  const data = {items:[], prices:{}, holds:{}, promotions:{}, giftRemaining:10, partnerGiftRemaining:10, ...catalog};
  const url = base + path;
  const dialog = page.locator(".muse-buy[open]");
  const card = kind => page.locator('.noel-trigger[data-gift="' + kind + '"]');
  const shot = async name => {
    if (!name.includes("dropping")) await page.evaluate(async () => {
      await Promise.allSettled(document.querySelector("dialog[open]")?.getAnimations({subtree:true})
        .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished) ?? []);
    });
    return page.screenshot({path:"temp/noel-" + (live ? "live-" : "") + width + "-" + name + ".png"});
  };
  page.on("pageerror", e => errors.push(e.message));
  page.on("popup", () => errors.push("unexpected popup"));
  await page.route("**/*", async route => {
    const request = route.request(), target = new URL(request.url()), path = target.pathname;
    if (target.origin !== base) {
      if (request.isNavigationRequest()) errors.push("external navigation");
      return route.abort();
    }
    if (!path.startsWith("/api/")) {
      if (request.method() !== "GET") return route.abort();
      if (path.endsWith("/noel/sleigh.webp")) {
        state.sheets++;
        if (artwork === "slow") {
          await new Promise(done => setTimeout(done,3200));
          return route.fulfill({path:"out/sites/muse/noel/sleigh.webp"});
        }
      }
      if (artwork === "missing" && path.includes("/noel/")) return route.abort();
      if (live) return route.continue();
      const file = resolve("out", "." + path + (path.endsWith("/") ? "index.html" : ""));
      return file.startsWith(resolve("out") + sep) && existsSync(file) ? route.fulfill({path:file}) : route.abort();
    }
    if (path === "/api/agent/access") {
      const input = request.postDataJSON();
      access.push(input);
      if (state.delay) await new Promise(done => setTimeout(done,state.delay));
      if (state.accessFailure) return route.fulfill({status:503,json:{message:"邮件发送失败，请稍后再试"}});
      if (state.badResponse) return route.fulfill({json:{}});
      if (input.action !== "free-partner" || input.planId !== "partner-basic" || (!input.send && input.code !== "12345678"))
        return route.fulfill({status:400,json:{message:"验证未通过或已过期，请重新获取。"}});
      return route.fulfill({json:{ok:true}});
    }
    if (path === "/api/orders") {
      const body = request.postDataJSON();
      creates.push(body);
      if (state.delay) await new Promise(done => setTimeout(done, state.delay));
      if (state.fail) return route.fulfill({status:409, json:{message:"暂时无法核价，请重试"}});
      const order = {
        id:"M"+randomUUID().replaceAll("-",""), token:randomUUID().replaceAll("-","").repeat(2), code:"6789",
        status:"pending", product:body.product, quantity:body.quantity, method:body.method, email:body.email,
        title:"ChatGPT Plus 成品账号 · 1 个月",
        amountCents:state.invalid ? 1990 : body.expectedUnitPriceCents, feeCents:0,
        createdAt:Date.now(), expiresAt:Date.now()+900000, qrImageUrl:"/api/payment-qr/"+body.method,
        christmasGift:true,
      };
      orders.set(order.id, order);
      return route.fulfill({status:201, json:order});
    }
    if (path === "/api/orders/lookup" || path === "/api/orders/report") {
      const ref = request.postDataJSON(), order = orders.get(ref.id);
      if (!order || ref.token !== order.token) return route.fulfill({status:404,json:{message:"订单不存在"}});
      if (state.lookupError) return route.fulfill({status:503,json:{message:"查询暂不可用"}});
      if (path.endsWith("/report")) { reports.push(ref.id); order.status = "reported"; }
      return route.fulfill({json:order});
    }
    if (path.startsWith("/api/payment-qr/")) {
      paymentImages.push(path);
      if (state.qrError) return route.fulfill({status:503,body:""});
      return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="white"/><text x="100" y="104" text-anchor="middle" font-size="12">TEST '+path.split("/").at(-1)+'</text></svg>'});
    }
    if (path === "/api/catalog/custom" && data.offline) return route.fulfill({status:503,json:{}});
    const fixtures = {
      "/api/skin": {skin, revision:Date.now()}, "/api/catalog/custom": data, "/api/catalog/sales": {counts:{}},
      "/api/availability":{stock:{}}, "/api/vibe-pay/product":{products:{},configured:false, enabled:false, productKey:"", outProductId:""},
    };
    return route.fulfill({json:fixtures[path] || {ok:true}});
  });
  await page.goto(url,{waitUntil:"domcontentloaded"});
  const finish = async () => {
    expect(page.url()).toEqual(url);
    expect(errors).toEqual([]);
    await page.close();
  };
  return {page, card, dialog, shot, finish, state, data, creates, access, orders, reports, paymentImages, url};
}

async function landed({page, card}) {
  await expect(page.locator(".muse-buy[open]")).toHaveCount(0);
  await expect(page.locator(".noel-gifts")).toHaveAttribute("data-flight","landed");
  await expect(page.locator(".noel-trigger")).toHaveCount(2);
  for (const kind of ["partner", "gpt"]) {
    await expect(card(kind)).toBeInViewport({ratio:.9});
    expect(await card(kind).evaluate(button => {
      const {x,y,width,height} = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(x+width/2,y+height/2)) && width >= 44 && height >= 44;
    })).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function showFlight(ctx) {
  const {page,shot} = ctx;
  await expect(page.locator(".noel-sleigh")).toBeVisible({timeout:live ? 18000 : 5000});
  await page.locator(".noel-gifts").evaluate(el => {
    for (const animation of el.getAnimations({subtree:true})) { animation.pause(); animation.currentTime=2860; }
  });
  await expect(page.locator(".noel-canopy")).toHaveCount(2);
  if (await page.locator(".noel-sheet").count()) {
    const frames = await page.locator(".noel-sleigh").evaluate(sleigh => {
      const view = sleigh.getBoundingClientRect();
      const strip = sleigh.querySelector(".noel-strip");
      const sheet = sleigh.querySelector(".noel-sheet");
      const positions = new Set();
      for (let frame=0;frame<16;frame++) {
        for (const a of sleigh.getAnimations({subtree:true})) a.currentTime=(frame+.5)*760/16;
        const x = new DOMMatrix(getComputedStyle(strip).transform).m41;
        const y = new DOMMatrix(getComputedStyle(sheet).transform).m42;
        positions.add(Math.round(-x/sleigh.offsetWidth)+","+Math.round(-y/sleigh.offsetHeight));
      }
      for (const a of sleigh.getAnimations({subtree:true})) a.currentTime=2860;
      return {positions:[...positions],width:view.width};
    });
    expect(frames.width).toBeGreaterThan(170);
    expect(frames.positions).toEqual(Array.from({length:16},(_,i)=>i%4+","+Math.floor(i/4)));
  }
  await shot("dropping");
  const boxes = await page.locator(".noel-trigger").evaluateAll(buttons => buttons.map(el => {
    const box = el.getBoundingClientRect();
    return {x:box.x, y:box.y, right:box.right, visible:getComputedStyle(el).visibility};
  }));
  expect(boxes[0].visible).toBe("visible");
  expect(boxes[1].visible).toBe("visible");
  expect(boxes[0].right).toBeLessThan(boxes[1].x);
  expect(boxes[0].y).toBeLessThan(boxes[1].y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator(".noel-gifts").evaluate(el => el.getAnimations({subtree:true}).forEach(a => a.play()));
  await landed(ctx);
  await shot("landed");
}
async function preparePartner({card, dialog}) {
  await expect(card("partner")).toContainText("¥0");
  await card("partner").click();
  await expect(dialog.getByRole("heading")).toHaveText("标准合伙人");
  await expect(dialog.locator(".noel-price")).toHaveText("¥0免费开通");
  await expect(dialog).toContainText("利润分成 20%");
  await expect(dialog).not.toContainText(/4\.90|19\.90|支付宝|收款码|限量/);
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await dialog.getByLabel("怎么称呼你").fill("示例");
  await dialog.getByLabel("推广渠道").selectOption("个人网站");
  await dialog.getByLabel("渠道名称或简介").fill("数字商品资讯");
  await dialog.getByLabel("联系邮箱").fill("sample@example.com");
}
async function fullFlow(width, height, path) {
  const ctx = await shop(width,height,path);
  const {page, card, dialog, shot, finish, creates, access, paymentImages, reports, url} = ctx;
  try {
    await showFlight(ctx);
    await expect(page.locator("html")).toHaveAttribute("data-skin","goat");
    await preparePartner(ctx);
    expect(creates).toHaveLength(0);
    expect(page.url()).toEqual(url);
    await shot("partner");
    await dialog.getByRole("button",{name:"获取邮箱验证码"}).click();
    await expect(dialog.getByLabel("邮箱验证码")).toBeVisible();
    await expect(dialog.getByLabel("邮箱验证码")).toBeFocused();
    await shot("partner-code");
    await dialog.getByLabel("邮箱验证码").fill("98765432");
    await dialog.getByLabel("关闭下单窗口").click();
    await landed(ctx);
    await card("partner").click();
    await expect(dialog.getByLabel("邮箱验证码")).toBeVisible();
    await expect(dialog.getByLabel("邮箱验证码")).toHaveValue("");
    await expect(dialog.getByRole("button",{name:/秒后可重发/})).toBeDisabled();
    expect(access).toHaveLength(1);
    expect(await page.evaluate(email => [localStorage,sessionStorage].some(store =>
      Object.values(store).some(value => value.includes(email) || value.includes("98765432") || value.includes("数字商品资讯"))
    ),access[0].email)).toBe(false);
    await dialog.getByLabel("邮箱验证码").fill("12345678");
    await dialog.getByRole("button",{name:"确认免费开通"}).click();
    await expect(dialog.getByText("标准合伙人已开通")).toBeVisible();
    await expect(dialog.getByRole("link",{name:/进入代理工作台/})).toHaveAttribute("href","/agent/");
    expect(creates).toHaveLength(0);
    expect(paymentImages).toHaveLength(0);
    expect(access).toHaveLength(2);
    expect(access[0]).toMatchObject({action:"free-partner",planId:"partner-basic",source:"christmas",
      channel:"个人网站",applicant:"示例",intro:"数字商品资讯",email:"sample@example.com",send:true});
    expect(access[0]).not.toHaveProperty("code");
    expect(access[1]).toEqual({...access[0],send:false,code:"12345678"});
    expect(JSON.stringify(access)).not.toMatch(/amountCents|priceCents|shareBps|method|requestId/i);
    await shot("partner-complete");
    await dialog.getByLabel("关闭下单窗口").click();
    await landed(ctx);
    await expect(card("partner")).toContainText("已开通");
    await card("partner").click();
    await expect(dialog.getByText("标准合伙人已开通")).toBeVisible();
    await page.keyboard.press("Escape");
    await landed(ctx);
    expect(access).toHaveLength(2);
    await card("gpt").click();
    await expect(dialog.getByRole("heading")).toHaveText("ChatGPT Plus 成品号");
    await dialog.getByLabel("收件邮箱").fill("gpt@example.com");
    await dialog.getByLabel("支付方式").selectOption("wechat");
    await dialog.locator(".muse-agreement label").click();
    await shot("gpt");
    await dialog.getByRole("button",{name:"微信支付 ¥69"}).click();
    await expect(dialog.getByAltText("微信收款码")).toBeVisible();
    expect(page.url()).toEqual(url);
    expect(creates).toHaveLength(1);
    expect(creates[0]).toMatchObject({product:"gpt",planId:"vietnamPlus30",christmasGift:true,quantity:1,
      expectedUnitPriceCents:6900,method:"wechat",acceptedTerms:true});
    expect(creates[0].partnerGift).toBeUndefined();
    await expect(dialog.getByText("付款备注请填订单码 6789")).toBeVisible();
    await shot("gpt-pay");
    await page.keyboard.press("Escape");
    await landed(ctx);
    await expect(card("partner")).toContainText("已开通");
    await card("partner").click();
    await expect(dialog.getByText("标准合伙人已开通")).toBeVisible();
    await page.keyboard.press("Escape");
    await landed(ctx);
    expect(access).toHaveLength(2);
    await card("gpt").click();
    await expect(dialog.getByAltText("微信收款码")).toBeVisible();
    expect(creates).toHaveLength(1);
    await dialog.getByRole("button",{name:"我已付款，提交确认"}).click();
    await expect(dialog.getByText(/付款信息已提交，请勿重复付款/).first()).toBeVisible();
    expect(reports).toHaveLength(1);
    await dialog.getByRole("button",{name:"返回商品"}).click();
    await landed(ctx);
    await finish();
    console.log(width + "px: sleigh, free activation without payment, GPT checkout, resume and close OK");
  } catch (e) { await shot("failure"); throw e; }
}

async function otpErrors() {
  const ctx = await shop(768,1024,"/gmail/",{motion:false,catalog:{partnerGiftRemaining:0,partnerGiftBusy:true}});
  const {page, card, dialog, state, creates, access, paymentImages, finish} = ctx;
  await landed(ctx);
  await expect(page.locator(".noel-sleigh")).toHaveCount(0);
  expect(state.sheets).toBe(0);
  await card("partner").click();
  const send = dialog.getByRole("button",{name:"获取邮箱验证码"});
  await send.click();
  expect(access).toHaveLength(0);
  await page.keyboard.press("Escape");
  await landed(ctx);
  await preparePartner(ctx);
  state.accessFailure = true;
  await send.click();
  await expect(dialog.getByRole("alert")).toContainText("邮件发送失败");
  state.accessFailure = false;
  state.delay = 1200;
  const started = Date.now();
  await send.click();
  await expect(dialog.getByRole("button",{name:"正在发送验证码…"})).toBeDisabled({timeout:850});
  const feedback = Date.now()-started;
  expect(feedback).toBeLessThan(1000);
  await dialog.getByLabel("关闭下单窗口").click();
  await landed(ctx);
  await card("gpt").click();
  await page.waitForTimeout(1300);
  await expect(dialog.getByRole("heading")).toHaveText("ChatGPT Plus 成品号");
  await page.keyboard.press("Escape");
  await landed(ctx);
  state.delay=0;
  await card("partner").click();
  const code = dialog.getByLabel("邮箱验证码");
  const confirm = dialog.getByRole("button",{name:"确认免费开通"});
  await expect(code).toBeVisible();
  await expect(dialog.getByRole("button",{name:/秒后可重发/})).toBeDisabled();
  expect(access).toHaveLength(2);
  await page.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 65_000;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await dialog.getByRole("button",{name:"重新发送验证码"}).click();
  await expect(dialog.getByRole("button",{name:/秒后可重发/})).toBeDisabled();
  expect(access).toHaveLength(3);
  await dialog.getByRole("button",{name:"更换邮箱"}).click();
  await expect(dialog.getByLabel("联系邮箱")).toHaveValue("sample@example.com");
  await dialog.getByLabel("联系邮箱").fill("changed@example.com");
  await send.click();
  await code.fill("123");
  await confirm.click();
  expect(access).toHaveLength(4);
  await code.fill("99999999");
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("验证未通过");
  state.badResponse = true;
  await code.fill("12345678");
  await confirm.click();
  await expect(dialog.getByRole("alert")).toContainText("暂时无法确认");
  await expect(dialog.getByText("标准合伙人已开通")).toHaveCount(0);
  state.badResponse = false;
  await confirm.click();
  await expect(dialog.getByText("标准合伙人已开通")).toBeVisible();
  expect(access.at(-1)).toMatchObject({email:"changed@example.com",send:false});
  expect(creates).toHaveLength(0);
  // The GPT form above may preload its own payment image, never a partner QR.
  expect(paymentImages.every(path=>path==="/api/payment-qr/alipay")).toBe(true);
  await finish();
  console.log("OTP validation, change email, stale response, malformed success, no paid checkout OK. Button feedback "+feedback+" ms");
}

async function verificationExpiry() {
  const ctx = await shop(390,844,"/account/",{motion:false});
  const {page,card,dialog,access,state,finish} = ctx;
  await landed(ctx);
  await preparePartner(ctx);
  state.delay=1200;
  await dialog.getByRole("button",{name:"获取邮箱验证码"}).click();
  await page.keyboard.press("Escape");
  await landed(ctx);
  await card("partner").click();
  await expect(dialog.getByLabel("邮箱验证码")).toBeVisible();
  expect(access).toHaveLength(1);
  await page.keyboard.press("Escape");
  await landed(ctx);
  await page.evaluate(() => {
    const now=Date.now;
    Date.now=()=>now()+301_000;
  });
  await card("partner").click();
  await expect(dialog.getByRole("button",{name:"获取邮箱验证码"})).toBeVisible();
  await expect(dialog.getByLabel("联系邮箱")).toHaveValue("");
  await expect(dialog.getByLabel("怎么称呼你")).toHaveValue("");
  await expect(dialog.getByLabel("邮箱验证码")).toHaveCount(0);
  expect(access).toHaveLength(1);
  await finish();
  console.log("Reopen during send, no duplicate mail, memory-only contact expires after five minutes OK");
}

async function slowArtwork() {
  for (const artwork of ["slow","missing","metered"]) {
    const ctx=await shop(390,844,"/",{artwork});
    const {page,card,shot,state,dialog,finish}=ctx;
    await expect(page.locator(".noel-sleigh .noel-light")).toBeVisible({timeout:live ? 18000 : 3500});
    await page.locator(".noel-gifts").evaluate(el=>{
      for (const animation of el.getAnimations({subtree:true})) { animation.pause(); animation.currentTime=2860; }
    });
    await expect(page.locator(".noel-deer")).toBeInViewport({ratio:.95});
    await expect(page.locator(".noel-wave")).toBeInViewport({ratio:.95});
    await expect(page.locator(".noel-canopy")).toHaveCount(2);
    if (artwork==="missing") {
      await expect(page.locator('.noel-parcel[data-ready="false"]')).toHaveCount(2);
      await expect(page.locator('.noel-silk[data-ready="false"]')).toHaveCount(2);
      await shot("dropping-light");
    }
    expect(state.sheets).toBe(artwork==="metered"?0:1);
    if (artwork==="slow") {
      await page.locator(".noel-gifts").evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.play()));
    } else {
      await page.emulateMedia({reducedMotion:"reduce"});
    }
    await landed(ctx);
    if (artwork==="missing") await shot("light-landed");
    await card("partner").click();
    await expect(dialog.locator(".noel-price")).toHaveText("¥0免费开通");
    await page.keyboard.press("Escape");
    await landed(ctx);
    expect(ctx.creates).toHaveLength(0);
    await finish();
  }
  console.log("Slow sheet, missing artwork and metered connections retain Santa and both gift buttons");
}

async function retryAndResume() {
  const ctx=await shop(390,800,"/mail/",{motion:false});
  const {page,card,dialog,state,creates,orders,finish} = ctx;
  await landed(ctx);
  await card("gpt").click();
  await dialog.getByLabel("收件邮箱").fill("retry@example.com");
  const pay = dialog.getByRole("button",{name:"支付宝支付 ¥69"});
  await pay.click();
  expect(creates).toHaveLength(0);
  await dialog.locator(".muse-agreement label").click();
  state.fail=true;
  await pay.click();
  await expect(dialog.getByText("暂时无法核价，请重试")).toBeVisible();
  state.fail=false;
  state.delay=900;
  await pay.click();
  await expect(dialog.getByRole("button",{name:/正在准备付款码/})).toBeDisabled();
  await dialog.getByLabel("关闭下单窗口").click();
  await landed(ctx);
  await card("partner").click();
  await expect.poll(()=>orders.size).toBe(1);
  await expect(dialog.getByRole("heading")).toHaveText("标准合伙人");
  await expect(dialog.locator("img[alt*=收款码]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await landed(ctx);
  expect(creates).toHaveLength(2);
  expect(creates[0].requestId === creates[1].requestId).toBe(true);
  await page.reload({waitUntil:"domcontentloaded"});
  await landed(ctx);
  state.lookupError=true;
  await card("gpt").click();
  await expect(dialog.getByText("查询暂不可用")).toBeVisible();
  const qr = dialog.getByAltText("支付宝收款码");
  await expect(qr).toHaveCount(0);
  state.lookupError=false;
  await dialog.getByRole("button",{name:"重新查询订单"}).click();
  await expect(qr).toBeVisible();
  expect(creates).toHaveLength(2);
  await dialog.getByLabel("关闭付款窗口").click();
  await landed(ctx);
  await finish();
  console.log("GPT request retry, slow response after close, reload, lookup recovery OK");
}

async function unavailableAndValidation() {
  const ctx = await shop(360,720,"/gemini/",{motion:false,catalog:{giftRemaining:0,partnerGiftRemaining:0},skin:"default"});
  const {page,card,dialog,state,data,creates,finish} = ctx;
  await landed(ctx);
  await card("gpt").click();
  await expect(dialog.getByText(/这份礼物已领完/)).toBeVisible();
  await expect(dialog.locator("form")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await landed(ctx);
  await preparePartner(ctx);
  await expect(dialog.getByRole("button",{name:"获取邮箱验证码"})).toBeVisible();
  expect(creates).toHaveLength(0);
  await page.keyboard.press("Escape");
  await landed(ctx);
  data.giftRemaining=10;
  data.giftBusy=true;
  await card("gpt").click();
  await expect(dialog.getByText(/名额正在等待支付/)).toBeVisible();
  data.giftBusy=false;
  state.qrError=true;
  await dialog.getByRole("button",{name:"重新查询名额"}).click();
  await dialog.getByLabel("收件邮箱").fill("sample@example.com");
  await dialog.locator(".muse-agreement label").click();
  const pay = dialog.getByRole("button",{name:"支付宝支付 ¥69"});
  state.invalid=true;
  await pay.click();
  await expect(dialog.getByText(/礼物订单信息不符/)).toBeVisible();
  await expect(dialog.getByAltText("支付宝收款码")).toHaveCount(0);
  state.invalid=false;
  await pay.click();
  await expect(dialog.getByText("收款码加载失败，请重试。")).toBeVisible();
  state.qrError=false;
  await dialog.getByRole("button",{name:"重新加载收款码"}).click();
  await expect(dialog.getByAltText("支付宝收款码")).toBeVisible();
  expect(creates).toHaveLength(2);
  await finish();
  console.log("GPT sold out, busy, invalid amount and QR retry, free gift independence OK");
}

async function unavailableCatalogue() {
  const ctx = await shop(375,812,"/",{motion:false,catalog:{offline:true}});
  await landed(ctx);
  await expect(ctx.card("gpt")).toContainText("重试");
  await preparePartner(ctx);
  await ctx.dialog.getByRole("button",{name:"获取邮箱验证码"}).click();
  await expect(ctx.dialog.getByLabel("邮箱验证码")).toBeVisible();
  await ctx.page.keyboard.press("Escape");
  await landed(ctx);
  await ctx.card("gpt").click();
  await expect(ctx.dialog.getByText(/暂时无法获取 GPT 礼物名额/)).toBeVisible();
  ctx.data.offline=false;
  await ctx.dialog.getByRole("button",{name:"重新查询名额"}).click();
  await expect(ctx.dialog.getByLabel("收件邮箱")).toBeVisible();
  expect(ctx.creates).toHaveLength(0);
  await ctx.finish();
  console.log("Catalogue outage does not hide Santa or free membership; GPT recovers without an order");
}

async function legacyReceipts() {
  const ctx = await shop(390,844,"/partner/",{motion:false});
  const {page,finish} = ctx;
  await expect(page.locator(".holiday-offer")).toHaveCount(0);
  await expect(page.locator(".tier")).toHaveCount(6);
  await expect(page.locator("[data-gift]")).toHaveCount(0);
  await finish();
  const oldLink = await shop(390,844,"/partner/?gift=1",{motion:false});
  const pane=oldLink.page.locator("dialog[open]");
  await expect(pane.locator("h2")).toHaveText("标准合伙人");
  await expect(pane).toContainText("¥0 免费开通");
  await expect(pane).not.toContainText(/4\.90|支付宝|收款码/);
  await pane.getByLabel("怎么称呼你").fill("示例");
  await pane.getByLabel("渠道名称或简介").fill("示例渠道");
  await pane.getByLabel("联系邮箱").fill("link@example.com");
  await pane.getByRole("button",{name:"获取邮箱验证码"}).click();
  await pane.getByLabel("邮箱验证码").fill("87654321");
  await pane.locator(".close").click();
  await oldLink.page.locator('[data-tier="partner-pro"]').click();
  await expect(pane.getByLabel("联系邮箱")).toHaveValue("");
  await pane.locator(".close").click();
  await oldLink.page.locator('[data-tier="partner-basic"]').click();
  await expect(pane.getByLabel("怎么称呼你")).toHaveValue("示例");
  await expect(pane.getByLabel("邮箱验证码")).toHaveValue("");
  expect(oldLink.access).toHaveLength(1);
  await pane.getByLabel("邮箱验证码").fill("12345678");
  await pane.getByRole("button",{name:"确认免费开通"}).click();
  await expect(pane.locator("h2")).toHaveText("标准合伙人已开通");
  expect(oldLink.access.at(-1).source).toBe("christmas");
  expect(oldLink.creates).toHaveLength(0);
  await oldLink.finish();

  const receipt = await shop(390,844,"/partner/",{motion:false});
  const now=Date.now();
  const old = {id:"M"+randomUUID().replaceAll("-",""),token:randomUUID().replaceAll("-","").repeat(2),
    code:"6789",product:"partner",planId:"partner-basic",quantity:1,email:"old@example.com",method:"alipay",
    title:"标准合伙人 · 圣诞礼物",partnerGift:true,amountCents:490,feeCents:0,createdAt:now,expiresAt:now+900000,
    status:"pending",vibePay:{checkedAt:now,decision:"PURCHASE_REQUIRED",outProductId:"mock",purchaseUrl:"https://example.invalid/mock"}};
  receipt.orders.set(old.id,old);
  await receipt.page.evaluate(ref=>sessionStorage.setItem("partner-checkout-v1",JSON.stringify(ref)),
    {id:old.id,token:old.token,planId:old.planId,partnerGift:true});
  await receipt.page.reload();
  await expect(receipt.page.locator("#title")).toHaveText("标准合伙人现已免费");
  await expect(receipt.page.locator(".pay-qr")).toBeHidden();
  old.status="complete";
  await expect(receipt.page.locator("#title")).toHaveText("已开通");
  await expect(receipt.page.locator(".pay-view strong")).toContainText("40%");
  expect(receipt.creates).toHaveLength(0);
  await receipt.finish();
  console.log("Six tiers, no banner, legacy link now free, past paid receipt keeps original rate OK");
}

try {
  await fullFlow(1440,900,"/?utm_source=sample");
  await fullFlow(390,844,"/token/?utm_source=sample");
  await fullFlow(320,630,"/gpt/");
  await slowArtwork();
  await otpErrors();
  await verificationExpiry();
  await retryAndResume();
  await unavailableAndValidation();
  await unavailableCatalogue();
  await legacyReceipts();
} finally { await browser.close(); }
