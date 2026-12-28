import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { readFileSync, mkdirSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

import { leadxusProducts } from "../worker/leadxus.ts";
import { createTelegramAdminLink } from "../worker/telegram-admin.ts";
import { dailyRandomGrowth, salesAutoGrowth, SALES_BASE_AT, SALES_BASE_TOTAL } from "../worker/sales-growth.ts";
import workbenchUrls from "../desktop/workbench/urls.cjs";
import { buildRollSlots, easeInOutQuad, interpolateSales, SALES_ROLL_DURATION_MS } from "../src/lib/sales-roll.ts";

test("订单、收款核实和交付的数据库流程", async t => {
  mkdirSync("temp/worker", { recursive: true });
  const build = spawnSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "deploy", "--dry-run", "--outdir", "temp/worker"], { encoding: "utf8" });
  assert.equal(build.status, 0, build.stderr);
  const password = randomUUID() + randomUUID();


  const sentMessages = [], legacyMessages = [];
  let supplierPurchases = 0;
  const leadxusOrders = new Map();
  const fixtureKey = "rsk_live_" + "local-test-only";
  let leadxusTimeout = false, leadxusStatus = "completed", leadxusAvailable = true;
  const motherId = "422c95b8-aadb-4e1b-83ac-16132c9f884c";
  let missingLink = false;
  let motherPosts = 0, motherPrice = "550000", motherCode = "";
  const motherVariant = "3baf66a4-94ad-4212-93b5-e16e4cadf449";
  let offeredVariant = motherVariant;
  let geminiStockReads = 0;
  let supplierTimeout = false;
  let supplierNoInstructions = false;
  let deliveryFailure = false;
  let delayInvitation=false;
  let supplierBalanceEnough = true;
  let supplierStock = 10;
  let gmailTrade = "BATCH-16688";
  let gmailQuoteHook;
  let emptyGoods = new Set();
  let supplierQuoteErrors = new Map();
  let supplierQuotePrices = new Map();
  let supplierGoods = ""; let supplierQuantity = 0; let supplierRemark = "";
  const smsOutbox = new Map();
  const options = (redeemUrl = "", smsBindings = {}) => convertV4MiniflareOptions({ workers: [{ name: "test-store", ratelimits: { EMAIL_LIMIT: {namespace_id:"10292",simple:{limit:120,period:60}}, ACCESS_LIMIT: {namespace_id:"10291",simple:{limit:30,period:60}} }, modules: true, scriptPath: "temp/worker/index.js", compatibilityDate: "2026-10-01", d1Databases: { DB: "test-orders" }, bindings: { ...smsBindings, OWNER_NOTIFICATION_EMAIL: "shop@example.com", SUPPLIER_SUPPORT_EMAIL: "service@example.com", ADMIN_PASSWORD_HASH: createHash("sha256").update(password).digest("hex"), GMAIL_SCRIPT_URL: "https://mail.test/exec", GMAIL_SCRIPT_TOKEN: "test-token", SUPPLIER_APP_ID: "test-app", SUPPLIER_SECRET: "test-secret", LEADXUS_RESELLER_API_KEY: fixtureKey, MUSE310_REDEEM_URL: redeemUrl }, outboundService: async request => {
    const url = new URL(request.url);
    if (url.hostname === "dypnsapi.aliyuncs.com") {
      const phone = "+86"+url.searchParams.get("PhoneNumber");
      smsOutbox.set(phone,JSON.parse(url.searchParams.get("TemplateParam")).code);
      return Response.json({Code:"OK",Success:true});
    }
    if (url.hostname === "sms.test") {
      const {phone,code} = await request.json();
      smsOutbox.set(phone,code);
      return Response.json({ok:true});
    }
    if (url.hostname === "tal.leadxus.org") {
      assert.equal(request.headers.get("authorization"), "Bearer " + fixtureKey);
      const id = url.pathname.split("/").at(-1);
      const priceByProduct = new Map([[motherId,motherPrice],[leadxusProducts.museWarranty.id,"600000"], [leadxusProducts.vietnamPlus30.id,"9854000"], [leadxusProducts.gmailAccount.id,"750000"], [leadxusProducts.geminiPro3m.id,"2210000"], [leadxusProducts.codexPhone.id,"400000"]]);
      if (id === "d800571c-94b6-4aa1-9a02-900f8e46b7f1") {
        assert.equal(request.method, "GET");
        geminiStockReads++;
        return Response.json({success:true,data:{id,type:"instant",available:true,variants:[{id:"one",available:true,price:{micros:"2210000"}}],parameters:[]}});
      }
      if (url.pathname.includes("/products/")) {
        const micros = priceByProduct.get(id);
        assert.ok(micros);
        return Response.json({success:true,data:{id,type:"instant",available:leadxusAvailable,stock_status:leadxusAvailable?"in_stock":"out_of_stock",variants:[{id:id === motherId ? offeredVariant : "one",available:leadxusAvailable,price:{micros}}],parameters:[]}});
      }
      if (request.method === "POST") {
        const input = await request.json();
        assert.deepEqual(Object.keys(input).sort(), ["client_order_id","product_id","quantity","variant_id"]);
        assert.ok(Number.isInteger(input.quantity) && input.quantity >= 1 && input.quantity <= 10);
        assert.ok(priceByProduct.has(input.product_id));
        if (input.product_id === motherId) motherPosts++;
        const previous = leadxusOrders.get(input.client_order_id);
        if (previous) return Response.json({success:true,data:previous});
        const data = {order_id:"test-"+input.client_order_id,client_order_id:input.client_order_id,product:{id:input.product_id,variant_id:input.variant_id},quantity:input.quantity,total_price:{micros:String(Number(priceByProduct.get(input.product_id))*input.quantity)},status:"pending"};
        leadxusOrders.set(input.client_order_id,data);
        if (leadxusTimeout) return Response.json({success:false,error:{code:"TEMPORARILY_UNAVAILABLE"}},{status:503});
        return Response.json({success:true,data},{status:201});
      }
      const order = [...leadxusOrders.values()].find(o=>o.order_id===id);
      assert.ok(order);
      if (order.product.id === motherId) {
        const items = Array.from({length:order.quantity}, (_,i) => ({
          credentials: missingLink ? (motherCode || "TEST".repeat(5)) + String(i).padStart(4,"0") : "fixture-" + order.client_order_id + "-" + i,
          instructions: missingLink ? "The supplier has fulfilled your order." : '<a href="https://example.com/redeem">兑换</a><script>never-show</script>',
        }));
        return Response.json({success:true,data:{...order,status:"completed",delivery:{items}}});
      }
      const credentials = order.product.id === leadxusProducts.codexPhone.id ? "fixture-voucher" : order.product.id === leadxusProducts.geminiPro3m.id ? "CDK-fixture-code" : order.product.id === leadxusProducts.museWarranty.id ? "muse-fixture@example.com----fixture-pass----https://inbox.example.com/otp" : "account-fixture@example.com|fixture-password|fixture-2fa";
      return Response.json({success:true,data:{...order,status:leadxusStatus,delivery:leadxusStatus==="completed"?{items:Array.from({length:order.quantity},(_,index)=>({credentials:index?credentials.replace("fixture","fixture-"+index):credentials,instructions:"<script>upstream-brand</script>"}))}:null}});
    }
    if (url.hostname === "www.16688.com.cn") {
      const path = new URL(request.url).pathname;
      const params = await request.json();
      if (path.endsWith("/quotePrice") && params.goods_no === "G88230690" && gmailQuoteHook) await gmailQuoteHook();
      if (path.endsWith("/quotePrice") && supplierQuoteErrors.get(params.goods_no) === "network") throw new Error("simulated supplier quote failure");
      if (path.endsWith("/quotePrice")) return supplierQuoteErrors.has(params.goods_no) ? Response.json(supplierQuoteErrors.get(params.goods_no)) : Response.json({ code: 1, data: { balance_enough: supplierBalanceEnough, available_quantity: emptyGoods.has(params.goods_no) ? 0 : supplierStock, total_amount: supplierQuotePrices.get(params.goods_no) ?? (params.goods_no === "G27467630" ? 5.8 : params.goods_no === "G47298847" ? 14.39 * params.quantity : params.goods_no === "G88230690" ? 12.61 : params.goods_no === "G30430004" ? 4.85 : params.goods_no === "G42078548" ? 0.05 : params.goods_no === "G85161614" ? params.quantity * 1.03 : params.goods_no === "G82369242" ? 60.6 : params.goods_no === "G17614190" ? 58.5 : ["G95786160", "G88655555", "G75777360", "G63757710"].includes(params.goods_no) ? 3.10 : ["G37376813", "G43844575", "G66668406"].includes(params.goods_no) ? 4.12 : params.goods_no === "G39595340" ? 11.31 : params.goods_no === "G94215456" ? 40.65 : 110) } });
      if (path.endsWith("/create")) { supplierGoods = params.goods_no; supplierQuantity = params.quantity; supplierRemark = params.remark; supplierPurchases++; if (supplierTimeout) throw new Error("simulated network failure"); return Response.json({ code: 1, data: { trade_no: params.goods_no === "G88230690" ? gmailTrade : "TEST-16688", total_amount: params.goods_no === "G47298847" ? 14.39 * params.quantity : params.goods_no === "G88230690" ? 12.61 : params.goods_no === "G75777360" ? 3.27 : 3.10 } }); }
      if (path.endsWith("/query") && params.trade_no === "INVENTORY-ORDER") return Response.json({ code: 1, data: { goods_no: "G37376813", status: 4, cards: [{ code: "stock@example.com—pass--https://example.com/code" }], instruction: "说明" } });
      if (path.endsWith("/query") && params.trade_no === "MANUAL-BATCH") return Response.json({code:1,data:{goods_no:"G88230690",status:4,total_amount:12.61,cards:[{code:"manual-batch-a"},{code:"manual-batch-b"},{code:"manual-batch-c"}]}});
      if (path.endsWith("/query") && params.trade_no === "BATCH-16688") return Response.json({code:1,data:{goods_no:"G88230690",status:4,total_amount:12.61,cards:[{code:"new-batch-a"},{code:"new-batch-b"},{code:"new-batch-c"}]}});
      if (path.endsWith("/query") && params.trade_no === "GMAIL-BACKUP") return Response.json({code:1,data:{goods_no:"G88230690",status:4,cards:[{code:"backup-card-a"},{code:"backup-card-b"},{code:"backup-card-c"}]}});
      if (path.endsWith("/query") && params.trade_no === "GMAIL-STOCK") return Response.json({code:1,data:{goods_no:"G30430004",status:4,cards:[{code:"gmail-test-stock"}],instruction:"Gmail 专属说明"}});
      if (path.endsWith("/query") && params.trade_no === "MAIL-STOCK") return Response.json({code:1,data:{goods_no:"G24433963",status:4,cards:[{code:"mail-one-example"},{code:"mail-two-example"}]}});
      if (path.endsWith("/query") && params.trade_no === "GPT-STOCK") return Response.json({code:1,data:{goods_no:"G95786160",status:4,cards:[{code:"gpt-stock-card"}],instruction:"供应商原说明"}});
      if (path.endsWith("/query") && params.trade_no === "GPT-BACKUP-STOCK") return Response.json({code:1,data:{goods_no:"G88655555",status:4,cards:[{code:"gpt-backup-stock-card"}],instruction:"备选供应商说明"}});
      if (path.endsWith("/query") && params.trade_no === "OTHER-STOCK") return Response.json({code:1,data:{goods_no:"G12345678",status:4,cards:[{code:"other-stock-card"}]}});
      if (path.endsWith("/query") && supplierGoods === "G85161614") return Response.json({code:1,data:{status:4,cards:Array.from({length:supplierQuantity},(_,i)=>({code:`TEST-${i}`}))}});
      if (path.endsWith("/query") && supplierGoods === "G27467630") return Response.json({code:1,data:{goods_no:"G27467630",status:4,cards:[{code:"test@example.com----example-password----ABCDEFGHIJKLMNOP"}],instruction:supplierNoInstructions ? "" : "<p>打开api网站：<a href=\"https://dongvanfb.net/read_mail_box/\">邮箱读取</a>，粘贴全部卡密，点击 Read Inbox。</p>"}});
      if (path.endsWith("/query") && supplierGoods === "G47298847" && supplierQuantity>1 && params.trade_no==="TEST-16688") {
        return Response.json({code:1,data:{goods_no:"G47298847",status:4,cards:Array.from({length:supplierQuantity},(_,i)=>({code:"MULTI-CDK-"+i}))}});
      }
      if (path.endsWith("/query") && supplierNoInstructions) return Response.json({code:1,data:{status:4,cards:[{code:"TEST-CARD"}],instruction:""}});
      if (path.endsWith("/query")) return Response.json({ code: 1, data: { status: 4, cards: [{ code: supplierGoods === "G37376813" ? "muse@example.com—mailpass--https://example.com/code" : "TEST-CARD" }], instruction: `<h3>${supplierGoods === "G24324524" ? "新货源教程" : "旧货源教程"}</h3><p>打开 <a href="https://example.com/redeem">兑换地址</a></p>` } });
      throw new Error("unexpected supplier request");
    }
    assert.equal(new URL(request.url).hostname, "mail.test");
    const input = await request.json();
    if (input.purpose === "capability_probe") return Response.json({ ok: true, buyerDelivery: true, attachments: true });
    if (input.purpose === "customer_threads") return Response.json({ok:true,messages:[...legacyMessages,{id:"mail1",direction:"received",subject:"订单 1234",text:"hello",date:100,canReply:true},{id:"mail2",direction:"received",subject:"其他问题",text:"help",date:101,canReply:true}]});
    if (input.purpose === "customer_reply") { sentMessages.push(input); return Response.json({ok:true}); }
    if(delayInvitation && input.id?.startsWith("partner-login:")) await new Promise(resolve=>setTimeout(resolve,1300));
    if (input.purpose==="owner_notice" && input.to!=="shop@example.com") return Response.json({ok:false,message:"invalid_recipient"});
    if (deliveryFailure && input.purpose === "buyer_delivery") throw new Error("simulated mail timeout");
    sentMessages.push(input);
    return Response.json({ ok: true });
  } }] });
  const mf = new Miniflare(options());
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  for (const migration of readdirSync("migrations").filter(f => f.endsWith(".sql")).sort()) for (const statement of readFileSync(`migrations/${migration}`, "utf8").split(";").filter(s => s.trim())) await db.prepare(statement).run();
  const client = (headers = {}) => async (path, payload, cookie = "", origin = "https://shop.example") => {
    const response = await mf.dispatchFetch(`https://shop.example${path}`, { method: payload === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", Origin: origin, Cookie: cookie, ...headers }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  const call = client();
  const input = { product: "muse-token", planId: "10", inviteCode: "TEST-INVITE", method: "wechat", acceptedTerms: true, requestId: randomUUID(), amountCents: 1 };
  let order, session, other;
  await t.test("边缘限流按来源和用途隔离", async () => {
    const check = (ip, path="orders/find") => mf.dispatchFetch("https://shop.example/api/"+path, {
      method:"POST",headers:{"CF-Connecting-IP":ip,Origin:"https://shop.example","Content-Type":"application/json"},body:"{}"
    });
    for(let i=0;i<30;i++) assert.equal((await check("192.0.2.10")).status,400);
    const limited = await check("192.0.2.10");
    assert.equal(limited.status,429);
    assert.equal(limited.headers.get("Retry-After"),"60");
    assert.equal((await check("192.0.2.11")).status,400);
    assert.equal((await check("192.0.2.10","admin/login")).status,401);
    await db.prepare("DELETE FROM rate_limits").run();
  });
  await t.test("工作台限制跨站登录，异常统计仅登录可见并过期", async () => {
    const url = "/api/admin/security-notices";
    assert.equal((await call(url)).status,401);
    assert.equal((await call("/api/admin/login",{}, "", "https://daolingz46-tech.github.io")).status,403);
    for(let i=0;i<5;i++) assert.equal((await call("/api/admin/login",{})).status,401);
    const login = await call("/api/admin/login",{password});
    assert.deepEqual((await call(url,undefined,login.cookie)).data,{login:5,purchase:0});
    await db.prepare("UPDATE rate_limits SET expiresAt=0 WHERE key='incident:login'").run();
    assert.equal((await call(url,undefined,login.cookie)).data.login,0);
    await db.prepare("DELETE FROM rate_limits").run();
  });
  await t.test("Telegram 店主管理员链接仅用一次并可撤销结算权限", async () => {
    const chatId = "42", site = "https://musetoken.store";
    await db.prepare("INSERT INTO telegram_delivery_partners(chatId,approvedAt,role) VALUES(?,?,'admin')").bind(chatId,Date.now()).run();
    const ticket = new URL(await createTelegramAdminLink(db,chatId,"status=reported")).hash.slice(1);
    const login = origin => mf.dispatchFetch(site + "/api/admin/telegram-login", {
      method:"POST",headers:{ Origin:origin,"Content-Type":"application/json" },body:JSON.stringify({ticket}),
    });
    assert.equal((await login("https://shop.example")).status,403);
    const response = await login(site);
    assert.equal(response.status,200);
    assert.equal((await response.json()).destination,"status=reported");
    assert.equal((await login(site)).status,401);
    const cookies = response.headers.getSetCookie().map(cookie=>cookie.split(";")[0]).join("; ");
    assert.match(cookies,/^muse_admin=[a-f0-9]{64}$/);
    const settlement = () => mf.dispatchFetch(site+"/api/admin/owner-withdrawals",{headers:{Cookie:cookies}});
    assert.equal((await settlement()).status,200);
    assert.equal((await call("/api/admin/update",{action:"cancel_confirmation"}, cookies)).status,403);
    await db.prepare("DELETE FROM telegram_delivery_partners WHERE chatId=?").bind(chatId).run();
    assert.equal((await settlement()).status,401);
  });
  await t.test("服务器决定价格，4 位订单码包含前导零规则，邀请码必填", async () => {
    assert.equal((await call("/api/orders", { ...input, inviteCode: "" })).status, 400);
    const r = await call("/api/orders", input); assert.equal(r.status, 201); order = r.data;
    assert.equal(order.amountCents, 150); assert.match(order.code, /^\d{4}$/); assert.equal(order.status, "pending");
    assert.equal(order.qrImageUrl, "/api/payment-qr/wechat");
    const rows = await db.prepare("SELECT * FROM orders").all(); assert.equal(rows.results.length, 1);
    assert.notEqual(rows.results[0].tokenHash, order.token);
  });
  await t.test("并发重试不重复下单，修改参数不能复用旧请求", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => call("/api/orders", input)));
    assert.ok(results.every(r => r.data.id === order.id && r.data.code === order.code && r.data.token === order.token));
    assert.equal((await call("/api/orders", { ...input, planId: "300" })).status, 409);
    const created = await Promise.all(Array.from({ length: 6 }, () => call("/api/orders", { ...input, requestId: randomUUID() })));
    assert.equal(new Set([order.code, ...created.map(r => r.data.code)]).size, 7); other = created[0].data;
  });
  await t.test("改价后旧订单重试保留原金额，所有 Muse 档位按新价创建", async () => {
    for (const [planId, amountCents] of [["300",3990],["10",150]]) {
      const r = await call("/api/orders", { ...input, planId, email:"token@example.com", requestId: randomUUID() });
      assert.equal(r.data.amountCents, amountCents);
    }
    const oldPriceInput = { ...input, planId: "300", quantity: 2, requestId: randomUUID() };
    assert.equal((await call("/api/orders", oldPriceInput)).status,400);
    const original = (await call("/api/orders", {...oldPriceInput,email:"token@example.com"})).data;
    const oldPriceHash = createHash("sha256").update(JSON.stringify(["muse-token", original.title, 11060, oldPriceInput.inviteCode, oldPriceInput.method])).digest("hex");
    await db.prepare("UPDATE orders SET amountCents=?,inputHash=?,contactEmail=NULL WHERE id=?").bind(11060, oldPriceHash, original.id).run();
    const oldPriceRetry = await call("/api/orders", oldPriceInput);
    assert.equal(oldPriceRetry.status, 200);
    assert.equal(oldPriceRetry.data.id, original.id);
    assert.equal(oldPriceRetry.data.amountCents, 11060);
    const legacyInput = { ...input, requestId: randomUUID() };
    const legacy = (await call("/api/orders", legacyInput)).data;
    const oldHash = createHash("sha256").update(JSON.stringify(["muse-token", "Muse Token · 100亿 Token", 2900, legacyInput.inviteCode, legacyInput.method])).digest("hex");
    await db.prepare("UPDATE orders SET title=?,amountCents=?,inputHash=? WHERE id=?").bind("Muse Token · 100亿 Token", 2900, oldHash, legacy.id).run();
    const retried = await call("/api/orders", { ...legacyInput, planId: "100" });
    assert.equal(retried.data.id, legacy.id); assert.equal(retried.data.amountCents, 2900);
    assert.equal((await call("/api/orders", { ...legacyInput, planId: "200" })).status, 409);
    for (const planId of ["100","150","200"]) assert.equal((await call("/api/orders", {...input, planId, requestId: randomUUID()})).status,410);
    for (const quantity of [0, 11, 1.5, "2", null]) assert.equal((await call("/api/orders", {...input, quantity, requestId: randomUUID()})).status,400);
    const bulk = { ...input, quantity: 3, requestId: randomUUID() };
    const attempts = await Promise.all([call("/api/orders",bulk), call("/api/orders",bulk)]);
    assert.deepEqual(attempts.map(result=>result.status).sort(),[200,201]);
    assert.equal(attempts[0].data.code,attempts[1].data.code);
    assert.equal(attempts[0].data.id,attempts[1].data.id);
    assert.equal(attempts[0].data.quantity,3);
    assert.equal(attempts[0].data.amountCents,450);
    assert.equal((await call("/api/orders",{...bulk,quantity:2})).status,409);
    await db.prepare("DELETE FROM rate_limits").run();
  });
  await t.test("订单口令与管理权限隔离，拒绝跨站写入", async () => {
    assert.equal((await call("/api/orders/lookup", { id: order.id, token: order.code })).status, 404);
    assert.equal((await call("/api/admin/orders")).status, 401);
    assert.equal((await call("/api/admin/update", { id: order.id, action: "confirm" })).status, 401);
    assert.equal((await call("/api/orders", input, "", "https://evil.example")).status, 403);
    assert.equal((await call("/api/orders/lookup", order)).data.code, order.code);
  });
  await t.test("买家反馈不会变为已收款或计入收入", async () => {
    assert.equal((await call("/api/orders/report", {id:order.id,token:order.token})).data.status, "reported");
    const r = await call("/api/orders/report", { ...order, remarkConfirmed: true }); assert.equal(r.data.status, "reported");
    const login = await call("/api/admin/login", { password }); assert.equal(login.status, 200); session = login.cookie;
    const list = await call("/api/admin/orders", undefined, session); assert.equal(list.data.summary.awaiting, 1); assert.equal(list.data.summary.revenueCents, 0);
    assert.equal("tokenHash" in list.data.orders[0], false);
  });
  await t.test("鸿运工具须登录，缺少密钥或尝试提交真实卡时停止", async () => {
    const path = "/api/admin/hongyun";
    assert.equal((await call(path,{action:"me"})).status,401);
    assert.equal((await call(path,{action:"me"},session)).status,400);
    const request = {action:"sandbox",id:"demo-"+randomUUID(),value:"other",key:"hyv3_"+"demo".repeat(5)};
    assert.equal((await call(path,request,session)).status,400);
  });
  await t.test("核实收款的交易号选填，填写后不能重复使用", async () => {
    assert.equal((await call("/api/admin/update", { id: order.id, action: "complete", checked: true }, session)).status, 409);
    assert.equal((await call("/api/admin/update", { id: order.id, action: "confirm" }, session)).status, 200);
    assert.equal((await call("/api/admin/orders-updated")).status,401);
    const stamp = await call("/api/admin/orders-updated",undefined,session);
    assert.equal(stamp.status,200);
    assert.deepEqual(stamp.data,await db.prepare("SELECT MAX(updatedAt) AS stamp FROM orders").first());
    const list = await call("/api/admin/orders?q=" + order.code, undefined, session);
    assert.equal(list.data.count.total, 1); assert.equal(list.data.summary.revenueCents, 150); assert.equal(list.data.orders[0].status, "processing");
    const first = (await call("/api/orders", { product: "muse", email: "first@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() })).data;
    const second = (await call("/api/orders", { product: "muse", email: "second@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() })).data;
    const reference = "TEST-TRANSACTION-001";
    assert.equal((await call("/api/admin/update", { id: first.id, action: "confirm", checked: true, reference }, session)).status, 200);
    assert.equal((await call("/api/admin/update", { id: second.id, action: "confirm", checked: true, reference }, session)).status, 409);
  });
  await t.test("完成充值、审计记录、账号资料交付", async () => {
    assert.equal((await call("/api/admin/update", { id: order.id, action: "complete", checked: true }, session)).status, 200);
    assert.equal((await call("/api/orders/lookup", order)).data.status, "complete");
    const audit = await db.prepare("SELECT * FROM audit WHERE orderId=?").bind(order.id).all(); assert.equal(audit.results.length, 2);
    const account = (await call("/api/orders", { product: "muse", email: "buyer@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() })).data;
    assert.equal(account.amountCents, 800);
    assert.equal(account.title, "Muse AI · 新号 + 10亿 Token");
    await call("/api/admin/update", { id: account.id, action: "confirm", checked: true, reference: "TEST-ALIPAY-002" }, session);
    assert.equal((await call("/api/admin/update", { id: account.id, action: "complete", checked: true }, session)).status, 400);
    const delivery = { email: "delivered@example.com", password: "test-only", codeUrl: "https://example.com/code" };
    assert.equal((await call("/api/admin/update", { id: account.id, action: "complete", checked: true, delivery }, session)).status, 200);
    assert.deepEqual((await call("/api/orders/lookup", account)).data.delivery, delivery);
    const byId = await call("/api/orders/find", { identifier: account.id });
    assert.equal(byId.data.kind, "summary");
    const retired = createHash("sha256").update("order-id-access:"+account.id).digest("hex");
    assert.equal((await call("/api/orders/lookup", {id:account.id,token:retired})).status,404);
    assert.equal((await call("/api/orders/report", {id:account.id,token:retired,remarkConfirmed:true})).status,404);
    const byCode = await call("/api/orders/find", { identifier: account.code });
    assert.equal(byCode.status,403);
    assert.deepEqual(byCode.data,(await call("/api/orders/find",{identifier:"0000"})).data);
    assert.equal(byId.data.status,"complete");
    assert.equal("support" in byId.data,false);
    for(const key of ["support","code","title","amountCents","status"]) assert.equal(key in byCode.data,false);
    for (const secret of ["id", "token", "email", "target", "delivery", "tokenHash"]) assert.equal(secret in byCode.data, false);
    assert.equal((await call("/api/orders/report", { id: account.code, token: account.code, remarkConfirmed: true })).status, 404);
  });
  await t.test("过期订单允许核查迟到付款，已用码永不复用", async () => {
    await db.prepare("UPDATE orders SET expiresAt=? WHERE id=?").bind(Date.now() - 1000, other.id).run();
    assert.equal((await call("/api/orders/lookup", other)).data.status, "expired");
    assert.equal((await call("/api/orders/report", { ...other, remarkConfirmed: true })).data.status, "reported");
    assert.equal((await db.prepare("SELECT activeCode FROM orders WHERE id=?").bind(other.id).first()).activeCode, 1);
    await db.prepare("UPDATE orders SET createdAt=? WHERE id=?").bind(Date.now() - 40 * 86400000, order.id).run();
    await call("/api/admin/orders", undefined, session);
    assert.equal((await db.prepare("SELECT activeCode FROM orders WHERE id=?").bind(order.id).first()).activeCode, 1);
    const duplicate = await db.prepare("UPDATE OR IGNORE orders SET code=? WHERE id=?").bind(order.code, other.id).run();
    assert.equal(duplicate.meta.changes, 0);
    await call("/api/admin/logout", {}, session);
    assert.equal((await call("/api/admin/orders", undefined, session)).status, 401);
  });
  await t.test("新订单和首次付款反馈各生成一次手机推送任务", async () => {
    const endpoint = "https://web.push.apple.com/test-subscription";
    await db.prepare("INSERT INTO push_subscriptions(endpoint,subscription,createdAt) VALUES(?,?,?)")
      .bind(endpoint, JSON.stringify({ endpoint, expirationTime: null, keys: { auth: "a".repeat(22), p256dh: "b".repeat(87) } }), Date.now()).run();
    const request = { product: "muse-token", planId: "10", inviteCode: "PUSH-TEST", method: "wechat", acceptedTerms: true, requestId: randomUUID() };
    const created = (await call("/api/orders", request)).data;
    await call("/api/orders", request);
    await call("/api/orders/report", { ...created, remarkConfirmed: true });
    await call("/api/orders/report", { ...created, remarkConfirmed: true });
    const queued = await db.prepare("SELECT eventType FROM push_outbox WHERE orderId=? ORDER BY eventType").bind(created.id).all();
    assert.deepEqual(queued.results.map(row => row.eventType), ["created", "reported"]);
  });
  await t.test("仅主动开启的设备接收安全提醒，同窗口去重，关闭不影响订单推送", async () => {
    const endpoint = "https://web.push.apple.com/new-device";
    const path = "/api/admin/security-push";
    await db.prepare("INSERT INTO push_subscriptions VALUES(?,?,?)").bind(endpoint,"{}",Date.now()).run();
    const signIn = payload => mf.dispatchFetch("https://shop.example/api/admin/login", {
      method:"POST",headers:{"CF-Connecting-IP":"192.0.2.98",Origin:"https://shop.example","Content-Type":"application/json"},body:JSON.stringify(payload)
    });
    const deviceLogin = (await signIn({password})).headers.get("set-cookie").split(";")[0];
    const toggle = enabled => call(path,{endpoint,enabled},deviceLogin);
    assert.equal((await call(path,{endpoint,enabled:true})).status,401);
    assert.equal((await toggle(true)).data.security,true);
    await db.prepare("DELETE FROM rate_limits").run();
    const recipients = async () => (await db.prepare("SELECT endpoint FROM security_push_queue WHERE kind='login'").all()).results;
    for(let i=0;i<4;i++) await signIn({});
    assert.deepEqual(await recipients(),[]);
    await signIn({});
    await signIn({});
    assert.deepEqual(await recipients(),[{endpoint}]);
    assert.equal((await toggle(false)).data.security,false);
    assert.deepEqual(await recipients(),[]);
    assert.equal((await db.prepare("SELECT count(*) n FROM push_subscriptions").first()).n,2);
    await db.prepare("DELETE FROM push_subscriptions WHERE endpoint=?").bind(endpoint).run();
    await db.prepare("DELETE FROM rate_limits").run();
  });
  await t.test("公开健康检查不暴露订单；店主邮箱作为买家邮箱时仍按交付邮件处理", async () => {
    const health = await call("/api/health"); assert.equal(health.status, 200); assert.equal(health.data.ok, true);
    assert.deepEqual(Object.keys(health.data).sort(), ["checkedAt", "ok", "service"]);
    const login = await call("/api/admin/login", { password });
    const account = (await call("/api/orders", { product: "muse", email: "shop@example.com", method: "wechat", acceptedTerms: true, requestId: randomUUID() })).data;
    await call("/api/admin/update", { id: account.id, action: "confirm" }, login.cookie);
    assert.equal((await call("/api/admin/send-delivery", { id: account.id, card: "OWNER-TEST" }, login.cookie)).status, 200);
    assert.equal(sentMessages.find(m => m.text?.includes("OWNER-TEST")).purpose, "buyer_delivery");
    const list = await call("/api/admin/orders?q=" + account.code, undefined, login.cookie);
    assert.equal(list.data.orders[0].emailSendCount, 1); assert.ok(list.data.orders[0].emailSentAt);
  });
  await t.test("图文教程保存、图片读取和成品账号邮件交付权限", async () => {
    const login = await call("/api/admin/login", { password });
    const adminCookie = login.cookie;
    const account = (await createHistorical("/api/orders", { product: "muse", email: "tutorial-buyer@example.com", method: "wechat", acceptedTerms: true, requestId: randomUUID() })).data;
    assert.equal((await call("/api/admin/send-delivery", { id: account.id, card: "CARD-TEST" }, adminCookie)).status, 409);
    const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
    const uploaded = await mf.dispatchFetch("https://shop.example/api/admin/tutorial-image", { method: "POST", headers: { Origin: "https://shop.example", Cookie: adminCookie, "Content-Type": "image/png" }, body: png });
    assert.equal(uploaded.status, 201);
    const { url } = await uploaded.json();
    const image = await mf.dispatchFetch(`https://shop.example${new URL(url).pathname}`);
    assert.equal(image.status, 200); assert.equal(image.headers.get("content-type"), "image/png");
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), png);
    assert.equal((await call("/api/admin/tutorial", { title: "教程", blocks: [{ type: "image", url: "https://evil.example/pixel.png", caption: "x" }] }, adminCookie)).status, 400);
    assert.equal((await call("/api/admin/tutorial", { title: "教程", blocks: [{ type: "text", content: "第一步" }, { type: "image", url, caption: "截图" }] }, adminCookie)).status, 200);
    const tutorial = await call("/api/admin/tutorial", undefined, adminCookie);
    assert.equal(tutorial.data.blocks.length, 2);
    assert.equal((await call("/api/admin/update", { id: account.id, action: "confirm" }, adminCookie)).status, 200);
    assert.equal((await call("/api/admin/email-status", undefined, adminCookie)).data.buyerDelivery, true);
    const fastUpload=(size=png.length)=>mf.dispatchFetch("https://shop.example/api/admin/delivery-file/start",{
      method:"POST",headers:{Origin:"https://shop.example",Cookie:adminCookie,"Content-Type":"application/octet-stream",
        "X-Delivery-File":encodeURIComponent(JSON.stringify({orderId:account.id,name:"说明.png",mime:"image/png",size}))},body:png});
    assert.equal((await fastUpload(png.length+1)).status,400);
    const parallel=await Promise.all(Array.from({length:5},()=>fastUpload()));
    assert.deepEqual(parallel.map(r=>r.status).sort(),[201,201,201,201,413]);
    const ready=(await call("/api/admin/delivery-files?orderId="+account.id,undefined,adminCookie)).data.files;
    assert.equal(ready.length,4);
    for(const file of ready){
      assert.equal(file.uploadedBytes,png.length);
      assert.equal(file.name,"说明.png");
      assert.equal((await call("/api/admin/delivery-file/remove",{id:file.id},adminCookie)).status,200);
    }
    const started = await call("/api/admin/delivery-file/start", { orderId: account.id, name: "步骤.png", mime: "image/png", size: png.length }, adminCookie);
    assert.equal(started.status, 201);
    const chunk = await mf.dispatchFetch(`https://shop.example/api/admin/delivery-file/${started.data.id}/0`, { method: "POST", headers: { Origin: "https://shop.example", Cookie: adminCookie, "Content-Type": "application/octet-stream" }, body: png });
    assert.equal(chunk.status, 200);
    assert.equal((await mf.dispatchFetch(`https://shop.example/api/delivery-files/${started.data.id}`)).status, 403);
    assert.equal((await call("/api/admin/send-delivery", { id: account.id, card: "CARD-TEST", includeTutorial: false, fileIds: [started.data.id] }, adminCookie)).status, 200);
    const firstMail = sentMessages.find(message => message.to === "tutorial-buyer@example.com");
    assert.equal(firstMail.html.includes(url), false);
    assert.equal(firstMail.attachments.length, 1);
    assert.equal((await mf.dispatchFetch(firstMail.attachments[0].url)).status, 200);
    const expired = new URL(firstMail.attachments[0].url);
    assert.match(expired.search,/^\?signature=[a-f0-9]{64}$/);
    expired.searchParams.set("signature","000000000000"+expired.searchParams.get("signature").slice(12));
    assert.equal((await mf.dispatchFetch(expired)).status,403);
    const video = Uint8Array.from({ length: 1_800_123 }, (_, i) => i % 251);
    const videoStart = await call("/api/admin/delivery-file/start", { orderId: account.id, name: "video.mp4", mime: "video/mp4", size: video.length }, adminCookie);
    const uploadPart = part => mf.dispatchFetch(`https://shop.example/api/admin/delivery-file/${videoStart.data.id}/${part}`, { method: "POST", headers: { Origin: "https://shop.example", Cookie: adminCookie, "Content-Type": "application/octet-stream" }, body: video.slice(part * videoStart.data.chunkBytes, (part + 1) * videoStart.data.chunkBytes) });
    assert.equal((await uploadPart(0)).status, 200);
    assert.equal((await call("/api/admin/send-delivery", { id: account.id, card: "VIDEO", fileIds: [videoStart.data.id], confirmResend:true }, adminCookie)).status, 400);
    assert.equal((await uploadPart(1)).status, 200);
    assert.equal((await call("/api/admin/send-delivery", { id: account.id, card: "VIDEO", fileIds: [videoStart.data.id], confirmResend:true }, adminCookie)).status, 200);
    const videoMail = sentMessages.find(m => m.attachments?.some(file => file.name === "video.mp4"));
    const downloaded = await mf.dispatchFetch(videoMail.attachments[0].url);
    assert.equal(downloaded.status, 200);
    assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()), video);
    assert.equal((await call("/api/admin/send-delivery", { id: account.id, card: "CARD-TEST-AGAIN", includeTutorial: true, fileIds: [], confirmResend:true }, adminCookie)).status, 200);
    assert.equal((await db.prepare("SELECT sendCount FROM delivery_emails WHERE orderId=?").bind(account.id).first()).sendCount, 3);
    const delivered = (await call("/api/orders/lookup", account)).data;
    assert.equal(delivered.status, "complete"); assert.equal(delivered.delivery.method, "email");
    assert.ok(sentMessages.some(message => message.to === "tutorial-buyer@example.com" && message.html.includes("CARD-TEST-AGAIN") && message.html.includes(url)));
    const stored = await db.prepare("SELECT delivery FROM orders WHERE id=?").bind(account.id).first();
    assert.equal(stored.delivery.includes("CARD-TEST"), false);
  });
  await t.test("GPT 核款后手动采购并发送，重复发货不重复采购", async () => {
    session = (await call("/api/admin/login", { password })).cookie;
    const oldAccount = await call("/api/orders", { product: "gpt", planId: "halfPriceAccount", email: "old@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() });
    const newAccount = await createHistorical("/api/orders", { product: "gpt", planId: "halfPriceAccountOneMonth", email: "new@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() });
    assert.equal(oldAccount.data.title, "GPT · 两个月半价资格账号");
    assert.equal(newAccount.data.title, "GPT · 一个月半价资格账号");
    assert.equal(newAccount.data.amountCents, 1500);
    assert.equal((await db.prepare("SELECT supplierPlan FROM orders WHERE id=?").bind(oldAccount.data.id).first()).supplierPlan, "halfPriceAccount");
    assert.equal((await db.prepare("SELECT supplierPlan FROM orders WHERE id=?").bind(newAccount.data.id).first()).supplierPlan, "halfPriceAccountOneMonth");
    const payload = { product: "gpt", planId: "philippinesTopup", email: "gpt@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() };
    const created = await call("/api/orders", payload); assert.equal(created.status, 201); assert.equal(created.data.amountCents, 12800);
    const gpt = created.data;
    const priorHash = createHash("sha256").update(JSON.stringify(["gpt", gpt.title, 11900, payload.email, payload.method])).digest("hex");
    const currentHash = createHash("sha256").update(JSON.stringify(["gpt", gpt.title, 12800, payload.email, payload.method])).digest("hex");
    const oldTitleHash=createHash("sha256").update(JSON.stringify(["gpt","GPT · 菲律宾正价代充",12800,payload.email,payload.method])).digest("hex");
    await db.prepare("UPDATE orders SET inputHash=? WHERE id=?").bind(oldTitleHash,gpt.id).run();
    assert.equal((await call("/api/orders",payload)).data.id,gpt.id);

    await db.prepare("UPDATE orders SET amountCents=?,inputHash=? WHERE id=?").bind(11900, priorHash, gpt.id).run();
    const priorRetry = await call("/api/orders", payload);
    assert.equal(priorRetry.data.id, gpt.id); assert.equal(priorRetry.data.amountCents, 11900);
    await db.prepare("UPDATE orders SET amountCents=?,inputHash=? WHERE id=?").bind(12800, currentHash, gpt.id).run();
    assert.equal((await call("/api/admin/supplier-deliver", { id: gpt.id }, session)).status, 409);
    assert.equal(supplierPurchases, 0);
    const tokenWithEmail = await call("/api/orders", { product: "muse-token", planId: "10", inviteCode: "INVITE", email: "token@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() });
    assert.equal(tokenWithEmail.status, 201);
    assert.equal((await call("/api/admin/contact-buyer", { id: tokenWithEmail.data.id, message: "充值进度" }, session)).status, 200);
    const tokenId = tokenWithEmail.data.id;
    await call("/api/admin/update",{id:tokenId,action:"confirm"},session);
    assert.equal((await call("/api/admin/delivery-files?orderId="+tokenId,undefined,session)).status,200);
    const tokenDelivery = await call("/api/admin/send-delivery",{id:tokenId,freeText:true,card:"充值已完成"},session);
    assert.equal(tokenDelivery.status,200);
    assert.equal(tokenDelivery.data.to,"token@example.com");
    assert.ok(sentMessages.some(item=>item.to==="token@example.com" && item.text.includes("充值已完成")));
    assert.ok(sentMessages.some(item => item.to === "token@example.com" && item.text.includes("充值进度")));
    assert.equal((await call("/api/admin/contact-buyer", { id: gpt.id, message: "请联系店主 QQ 123" })).status, 401);
    assert.equal((await call("/api/admin/contact-buyer", { id: gpt.id, message: "请联系店主 QQ 123" }, session)).status, 200);
    assert.equal((await call("/api/admin/contact-buyer", { id: gpt.id, message: "请联系店主 QQ 123" }, session)).status, 409);
    assert.ok(sentMessages.some(item => item.to === "gpt@example.com" && item.text.includes("QQ 123")));
    const suggestion = await call("/api/product-request", { id: randomUUID(), message: "希望上架 Grok" });
    assert.equal(suggestion.status, 200);
    assert.ok(sentMessages.some(item => item.purpose === "owner_notice" && item.text.includes("Grok")));
    supplierStock=null;
    const availability = await call("/api/availability");
    assert.equal(availability.data.stock.philippinesTopup, null);
    assert.equal((await call("/api/admin/update", { id: gpt.id, action: "confirm" }, session)).status, 200);
    supplierStock = 0;
    assert.equal((await call("/api/admin/supplier-deliver", { id: gpt.id }, session)).status, 409);
    assert.equal((await call("/api/orders/lookup", gpt)).data.stockIssue, true);
    assert.equal(supplierPurchases, 0);
    supplierStock = 1;
    supplierBalanceEnough = false;
    const insufficient = await call("/api/admin/supplier-deliver", { id: gpt.id }, session);
    assert.equal(insufficient.status, 409); assert.match(insufficient.data.message, /运营钱包余额不足/); assert.equal(supplierPurchases, 0);
    supplierBalanceEnough = true;
    const selectedQuote=(await call("/api/admin/supplier-preview",{id:gpt.id},session)).data;
    const confirmed={expectedGoodsNo:selectedQuote.goodsNo,expectedCents:Math.round(selectedQuote.total*100)};
    for (const partial of [{},{expectedGoodsNo:confirmed.expectedGoodsNo},{expectedCents:confirmed.expectedCents}]) {
      const blocked=await call("/api/admin/supplier-deliver",{id:gpt.id,...partial},session);
      assert.equal(blocked.status,409);
      assert.match(blocked.data.message,/报价/);
      assert.equal(supplierPurchases,0);
    }
    for (const policy of ["paused=1", "paused=0,perOrder=1", "perOrder=NULL,daily=1"]) {
      await db.prepare("UPDATE purchase_policy SET "+policy+" WHERE currency='CNY'").run();
      const denied=await call("/api/admin/supplier-deliver", {id:gpt.id,...confirmed}, session);
      assert.equal(denied.status,409);
      assert.match(denied.data.message,/预算/);
      assert.equal(supplierPurchases,0);
      assert.equal(await db.prepare("SELECT orderId FROM supplier_fulfillment WHERE orderId=?").bind(gpt.id).first(),null);
    }
    await db.prepare("UPDATE purchase_policy SET daily=NULL").run();
    assert.equal((await call("/api/admin/supplier-deliver", { id: gpt.id, ...confirmed }, session)).status, 200);
    assert.equal(supplierPurchases, 1);
    assert.equal((await call("/api/admin/supplier-deliver", { id: gpt.id }, session)).status, 409);
    assert.equal(supplierPurchases, 1);
    assert.equal((await call("/api/orders/lookup", gpt)).data.status, "complete");
    const catalog = await call("/api/admin/catalog", undefined, session);
    assert.equal(catalog.data.products.find(item => item.supplier === "G53967132").sales, 1);
    assert.ok(!catalog.data.products.some(item => item.key === "halfPriceAccountOneMonth"));
    assert.ok(sentMessages.some(item => item.to === "gpt@example.com" && item.text.includes("TEST-CARD")));
    const gptMail = sentMessages.find(item => item.to === "gpt@example.com" && item.text.includes("TEST-CARD"));
    assert.doesNotMatch(gptMail.text, /<h3|<a /); assert.match(gptMail.text, /https:\/\/example.com\/redeem/);
    assert.equal((await call("/api/orders", { ...payload, planId: "halfPriceTopup", requestId: randomUUID() })).status, 410);
    const another = (await call("/api/orders", { ...payload, requestId: randomUUID() })).data;
    await call("/api/admin/update", { id: another.id, action: "confirm" }, session);
    supplierTimeout = true;
    assert.equal((await call("/api/admin/supplier-deliver", { id: another.id, ...confirmed }, session)).status, 502);
    supplierTimeout = false;
    assert.equal((await call("/api/admin/supplier-deliver", { id: another.id }, session)).status, 409);
    assert.equal(supplierPurchases, 2);

  });

  await t.test("Muse 新号缺货时不采购", async () => {
    const account = (await createHistorical("/api/orders", { product: "muse", email: "muse-buyer@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() })).data;
    assert.equal((await call("/api/admin/supplier-deliver", { id: account.id }, session)).status, 409);
    await call("/api/admin/update", { id: account.id, action: "confirm" }, session);
    const before = supplierPurchases;
    assert.equal((await call("/api/admin/supplier-preview",{id:account.id},session)).status,409);
    assert.equal((await call("/api/admin/supplier-deliver",{id:account.id},session)).status,409);
    assert.equal((await call("/api/admin/supplier-deliver", { id: account.id }, session)).status, 409);
    const manual = (await createHistorical("/api/orders", { product: "muse", email: "manual@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() })).data;
    await call("/api/admin/update", { id: manual.id, action: "confirm" }, session);
    await db.prepare("INSERT INTO delivery_emails(orderId,status,createdAt) VALUES(?,'sending',?)").bind(manual.id, Date.now()).run();
    assert.equal((await call("/api/admin/supplier-deliver", { id: manual.id }, session)).status, 409);
    assert.equal(supplierPurchases, before);
    const catalog = await call("/api/admin/catalog", undefined, session);
    assert.equal(catalog.data.products.find(item=>item.key==="museWarranty").fulfillment,"inventory");
  });

  async function seedHistoricalGptOrder(input, title, amountCents) {
    const { status, data } = await call("/api/orders", { ...input, planId: "vietnamPlus30" });
    assert.equal(status, 201);
    const inputHash = createHash("sha256").update(JSON.stringify(["gpt", title, amountCents, input.email, input.method])).digest("hex");
    await db.prepare("UPDATE orders SET supplierPlan=?,title=?,amountCents=?,inputHash=?,supplierProvider=NULL WHERE id=?")
      .bind(input.planId, title, amountCents, inputHash, data.id).run();
    return { ...data, title, amountCents };
  }

  async function createHistorical(path, input) {
    assert.equal(path, "/api/orders");
    if (input.product === "gpt") {
      const plans = {
        halfPriceAccountOneMonth: ["GPT · 一个月半价资格账号",1500],
        halfPriceTopup: ["GPT · 一个月半价代充",7500],
        vietnamPlus30: ["GPT Plus 成品号质保35天",10800],
        gmailAccount: ["Gmail · 谷歌邮箱成品号",1580],
      };
      const [title, amount] = plans[input.planId];
      return { status:201, data:await seedHistoricalGptOrder(input,title,amount) };
    }
    const result = await call(path, {...input,planId:input.planId==="basic"?"warranty":input.planId});
    assert.equal(result.status,201,JSON.stringify(result.data));
    const basic = input.planId==="basic";
    const amountCents = basic ? 1400 : 1800;
    const title = basic ? "Muse AI · 成品账号 + 10亿 Token · 无七天质保" : result.data.title;
    const inputHash = createHash("sha256").update(JSON.stringify(["muse",title,amountCents,input.email,input.method])).digest("hex");
    await db.prepare("UPDATE orders SET supplierProvider=NULL,supplierPlan=?,title=?,amountCents=?,inputHash=? WHERE id=?").bind(basic?"museBasic":"museWarranty",title,amountCents,inputHash,result.data.id).run();
    return {status:201,data:{...result.data,title,amountCents}};
  }

  await t.test("全月质保固定使用绿心货源，旧补货标志和定时巡检不能覆盖", async () => {
    const runtime = await mf.getWorker();
    await db.prepare("INSERT INTO plus_restock VALUES(1,'2026-12-20','restored')").run();
    try {
      await runtime.scheduled({scheduledTime:Date.UTC(2026,11,24),cron:"*/5 * * * *"});
      const source=(await call("/api/admin/catalog-suppliers",{key:"vietnamPlus30"},session)).data.items[0];
      assert.equal(source.goodsNo,"eb57a8fe-ee65-4246-9853-d03b329c5179");
      assert.equal(source.name,"Leadxus · 💚 ChatGPT Plus 1 month full warranty");
      assert.equal(source.usd,"9.854");
      const plus=(await call("/api/admin/catalog",undefined,session)).data.products.find(p=>p.key==="vietnamPlus30");
      assert.equal(plus.supplier,source.goodsNo);
      assert.equal(plus.priceCents,9000);
    } finally { await db.prepare("DELETE FROM plus_restock").run(); }
  });

  await t.test("新商品使用指定美元货源，核款询价后才采购，失败可安全重试", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const catalog = (await call("/api/admin/catalog", undefined, session)).data.products;
    assert.equal(catalog.filter(item => item.category === "Muse").length, 3);
    for (const [key, price, stockId] of [
      ["muse310", 5500, null],
      ["museOld", 1200, null],
      ["museWarranty", 800, null],
      ["vietnamPlus30", 9000, leadxusProducts.vietnamPlus30.id],
      ["gmailAccount", 1580, leadxusProducts.gmailAccount.id],
      ["codexPhone", 590, leadxusProducts.codexPhone.id],
      ["philippinesTopup", 12800, "G53967132"],
      ["mailCom", 500, "G24433963"],
      ["token:300亿 Token", 3990, motherId],
    ]) {
      const item = catalog.find(item => item.key === key);
      assert.equal(item.priceCents, price);
      assert.equal(item.supplier, stockId);
      assert.equal(item.fulfillment, key === "muse310" ? "manual" : ["museWarranty","museOld","mailCom"].includes(key) ? "inventory"
        : key === "token:300亿 Token" ? "leadxus" : /^token:/.test(key)
          ? "recharge"
        : key === "philippinesTopup" ? "manual" : "leadxus");
    }
    assert.deepEqual(catalog.filter(p=>p.provisionalUnitCents!=null).map(p=>[p.key,p.provisionalUnitCents]),[["philippinesTopup",10500]]);
    assert.ok(!catalog.some(item => ["museBasic", "halfPriceTopup", "halfPriceAccountOneMonth"].includes(item.key)));
    const detailPath = "/api/admin/leadxus-catalog?id=" + leadxusProducts.vietnamPlus30.id;
    assert.equal((await call(detailPath)).status,401);
    assert.equal((await call("/api/admin/leadxus-catalog?id=invalid",undefined,session)).status,400);
    const detail = await call(detailPath,undefined,session);
    assert.equal(detail.data.products[0].variants[0].micros,"9854000");
    assert.deepEqual(detail.data.products[0].availability,{available:true,stock_status:"in_stock"});
    const commissionCatalog = (await call("/api/admin/agents", undefined, session)).data.products;
    assert.equal(commissionCatalog.find(item => item.productKey === "museAccount").priceCents, 800);
    assert.equal(commissionCatalog.find(item => item.productKey === "gpt:vietnamPlus30").priceCents, 9000);
    const gmail = commissionCatalog.find(item => item.productKey === "gpt:gmailAccount");
    assert.equal(gmail.name, "全新 Gmail 账号 · 100% 支持移动端登录");
    assert.ok(gmail.details.includes("质保仅限手机端登录"));
    assert.equal(gmail.priceCents, 1580);
    assert.ok(!commissionCatalog.some(item => ["museAccountBasic", "gpt:halfPriceTopup", "gpt:halfPriceAccountOneMonth"].includes(item.productKey)));
    const purchaseBefore = supplierPurchases;
    for (const [product, planId, amount, cost] of [["gpt","vietnamPlus30",9000,6608],["gpt","gmailAccount",1580,503],["gpt","codexPhone",590,268]]) {
      const email = planId+"-leadxus@example.com";
      const created = await call("/api/orders",{product,planId,email,method:"wechat",acceptedTerms:true,requestId:randomUUID()});
      assert.equal(created.status,201);
      const id=created.data.id;
      assert.equal(created.data.amountCents,amount);
      if (planId === "gmailAccount") {
        assert.equal(created.data.title, gmail.name);
      }
      assert.equal((await call(`/api/admin/orders?q=${id}`,undefined,session)).data.orders[0].supplierProvider,"leadxus");
      assert.equal((await call("/api/admin/supplier-deliver",{id},session)).status,409);
      assert.equal(leadxusOrders.has(id),false);
      assert.equal((await call("/api/admin/update",{id,action:"confirm"},session)).status,200);
      const quote = await call("/api/admin/supplier-preview",{id},session);
      assert.equal(quote.status,200,JSON.stringify(quote.data));
      const purchase = {id,expectedGoodsNo:quote.data.goodsNo,expectedMicros:quote.data.micros,expectedVariantId:quote.data.variantId};
      assert.equal((await call("/api/admin/supplier-deliver",{...purchase,expectedMicros:"1"},session)).status,409);
      assert.equal(leadxusOrders.has(id),false);
      await db.prepare("UPDATE purchase_policy SET paused=1 WHERE currency='USD'").run();
      const blocked = await call("/api/admin/supplier-deliver",purchase,session);
      assert.equal(blocked.status,409);
      assert.match(blocked.data.message,/暂停/);
      assert.ok((await call("/api/admin/security-notices",undefined,session)).data.purchase>0);
      assert.equal(leadxusOrders.has(id),false);
      await db.prepare("UPDATE purchase_policy SET paused=0 WHERE currency='USD'").run();
      if (planId==="codexPhone") {
        assert.equal(quote.data.goodsNo,"bbcbbd53-c7a6-49b5-ac39-1c5894ab4c86");
        assert.equal(quote.data.usd,"0.40");
        assert.equal(commissionCatalog.find(item=>item.productKey==="gpt:codexPhone").priceCents,590);
      }
      if (planId==="vietnamPlus30") {
        assert.equal(created.data.title,"GPT Plus 成品号 · 1 个月全程质保");
        assert.equal(quote.data.usd,"9.854");
        assert.equal(quote.data.goodsNo,"eb57a8fe-ee65-4246-9853-d03b329c5179");
        assert.equal((await call("/api/admin/supplier-deliver",{...purchase,expectedGoodsNo:"34c189c0-274e-4cc1-ad42-3385479e6243"},session)).status,409);
        assert.equal((await call("/api/admin/supplier-deliver",{...purchase,expectedGoodsNo:"55fa68a5-ee6a-4074-a4ae-4e86a7e633c2"},session)).status,409);
        assert.equal((await call("/api/admin/supplier-deliver",{...purchase,expectedGoodsNo:"9bf7042e-2181-4880-80d2-5d451aec76fa"},session)).status,409);
        assert.equal(leadxusOrders.has(id),false);
        leadxusAvailable=false;
        const unavailable = (await call("/api/admin/catalog-suppliers",{key:planId},session)).data.items[0];
        assert.equal(unavailable.available,false);
        assert.equal(unavailable.productAvailable,false);
        assert.equal(unavailable.variantAvailable,false);
        assert.equal(unavailable.stock,0);
        assert.equal(unavailable.priority,"上游缺货");
        assert.equal(unavailable.usd,"9.854");
        assert.equal((await call("/api/admin/supplier-preview",{id},session)).status,409);
        leadxusAvailable=true;
        assert.equal((await call("/api/admin/supplier-preview",{id},session)).data.usd,"9.854");
        assert.equal(leadxusOrders.has(id),false);
        leadxusTimeout=true;
        assert.equal((await call("/api/admin/supplier-deliver",purchase,session)).status,502);
        leadxusTimeout=false;
        await db.prepare("INSERT INTO plus_restock VALUES(1,'2026-12-24','restored')").run();
        leadxusStatus="processing";
        assert.equal((await call("/api/admin/supplier-deliver",{id},session)).status,409);
        leadxusStatus="completed";
      }
      const responses = await Promise.all([call("/api/admin/supplier-deliver",purchase,session),call("/api/admin/supplier-deliver",purchase,session)]);
      assert.deepEqual(responses.map(r=>r.status).sort(),[200,409],JSON.stringify(responses));
      if (planId==="vietnamPlus30") {
        assert.equal(leadxusOrders.get(id).product.id,leadxusProducts.vietnamPlus30.id);
        await db.prepare("DELETE FROM plus_restock").run();
      }
      const paid = await db.prepare("SELECT costCents,supplierName FROM order_procurement_cost WHERE orderId=?").bind(id).first();
      assert.deepEqual(paid,{costCents:cost,supplierName:"Leadxus"});
      const mails = sentMessages.filter(item=>item.purpose==="buyer_delivery" && item.to===email);
      assert.equal(mails.length,1);
      assert.match(mails[0].text,/fixture-/);
      assert.doesNotMatch(mails[0].html,/upstream-brand|tal\.leadxus/);
      assert.equal((await call("/api/orders/lookup",created.data)).data.status,"complete");
    }
    assert.equal(leadxusOrders.size,3);
    assert.equal(supplierPurchases,purchaseBefore);
    const failed = (await call("/api/orders",{product:"gpt",planId:"gmailAccount",email:"refund-fixture@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:failed.id,action:"confirm"},session);
    const quote=(await call("/api/admin/supplier-preview",{id:failed.id},session)).data;
    leadxusStatus="refunded";
    assert.equal((await call("/api/admin/supplier-deliver",{id:failed.id,expectedGoodsNo:quote.goodsNo,expectedMicros:quote.micros,expectedVariantId:quote.variantId},session)).status,409);
    leadxusStatus="completed";
    assert.equal((await call("/api/admin/supplier-deliver",{id:failed.id},session)).status,409);
    assert.equal(leadxusOrders.size,4);
    assert.equal(sentMessages.some(item=>item.purpose==="buyer_delivery" && item.to==="refund-fixture@example.com"),false);
  });

  await t.test("批量采购、Mail.com 库存分配和交付件数与单笔收款一致", async () => {
    const previousStock=supplierStock;
    supplierStock=10;
    await db.prepare("DELETE FROM rate_limits").run();
    const create = async (product,planId,email,quantity=2) => {
      const result=await call("/api/orders",{product,planId,quantity,email,inviteCode:"BULK-INVITE",method:"wechat",acceptedTerms:true,requestId:randomUUID()});
      assert.equal(result.status,201,JSON.stringify(result.data));
      assert.equal((await call("/api/admin/update",{id:result.data.id,action:"confirm"},session)).status,200);
      return result.data;
    };
    const gpt = await create("gpt","vietnamPlus30","bulk-plus@example.com");
    assert.equal(gpt.amountCents,18000);
    let quote = (await call("/api/admin/supplier-preview",{id:gpt.id},session)).data;
    assert.equal(quote.micros,"19708000");
    assert.equal((await call("/api/admin/supplier-deliver",{id:gpt.id,expectedGoodsNo:quote.goodsNo,expectedMicros:quote.micros,expectedVariantId:quote.variantId},session)).status,200);
    assert.equal(leadxusOrders.get(gpt.id).quantity,2);
    assert.match(sentMessages.findLast(m=>m.to==="bulk-plus@example.com").text,/fixture-1/);
    const top = await create("muse-token","300","bulk-cdk@example.com");
    assert.equal(top.amountCents,7980);
    const topPreview=await call("/api/admin/supplier-preview",{id:top.id},session);
    assert.equal(topPreview.status,200,JSON.stringify(topPreview.data));
    quote = topPreview.data;
    assert.equal(quote.quantity,2);
    assert.equal(quote.micros,"1100000");
    const payload={id:top.id,expectedGoodsNo:quote.goodsNo,expectedMicros:quote.micros,expectedVariantId:quote.variantId};
    assert.equal((await call("/api/admin/supplier-deliver",payload,session)).status,200);
    assert.equal(leadxusOrders.get(top.id).quantity,2);
    const cards=sentMessages.findLast(m=>m.to==="bulk-cdk@example.com").text;
    assert.ok(cards.includes("fixture-"+top.id+"-0") && cards.includes("fixture-"+top.id+"-1"));
    assert.doesNotMatch(cards,/绝版号|验证码获取地址/);
    await db.prepare("DELETE FROM rate_limits").run();
    const mail = await create("gpt","mailCom","bulk-mail@example.com");
    assert.equal(mail.amountCents,1000);
    assert.equal((await call("/api/admin/supplier-preview",{id:mail.id},session)).status,409);
    for (const card of ["bulk-test-mail-1","bulk-test-mail-2"]) {
      await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt,costCents) VALUES(?,'gpt:G24433963',?,?,?,?,?)").bind(card,card,card,"bulk-test",Date.now(),100).run();
    }
    quote=(await call("/api/admin/supplier-preview",{id:mail.id},session)).data;
    assert.equal(quote.quantity,2);
    const request={id:mail.id,expectedGoodsNo:quote.goodsNo,expectedInventory:true};
    const results=await Promise.all([call("/api/admin/supplier-deliver",request,session),call("/api/admin/supplier-deliver",request,session)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409],JSON.stringify(results));
    const held=await db.prepare("SELECT COUNT(*) AS n FROM inventory_cards WHERE batchOrderId=?").bind(mail.id).first();
    assert.equal(held.n,2);
    assert.equal(sentMessages.filter(m=>m.to==="bulk-mail@example.com" && m.purpose==="buyer_delivery").length,1);
    supplierStock=previousStock;
  });

  await t.test("下架的 GPT 和 Muse 规格拒绝新订单", async () => {
    for (const planId of ["plusAccount", "plus15Day", "freeAccount", "halfPriceTopup", "halfPriceAccountOneMonth"]) {
      const response = await call("/api/orders", { product: "gpt", planId, email: "retired@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() });
      assert.equal(response.status, 410);
    }
    assert.equal((await call("/api/orders",{product:"muse",planId:"basic",email:"former-basic@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID()})).status,410);
  });

  await t.test("40 元 Plus 成品账号使用指定货源及售后邮箱", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const account = await seedHistoricalGptOrder({ product: "gpt", planId: "plusAccount", email: "plus@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() }, "GPT · Plus 成品账号", 4000);
    assert.equal(account.amountCents, 4000);
    await call("/api/admin/update", { id: account.id, action: "confirm" }, session);
    assert.equal((await call("/api/admin/supplier-deliver", { id: account.id, expectedGoodsNo:"G39595340", expectedCents:1131 }, session)).status, 200);
    assert.equal(supplierGoods, "G39595340");
    const plusMail=sentMessages.findLast(x=>x.to==="plus@example.com");assert.match(plusMail.text,/20 分钟/);assert.match(plusMail.text,/首次无法登录/);assert.match(plusMail.text,/2fa.vip/);
    const mail = sentMessages.find(item => item.to === "plus@example.com" && item.text.includes("TEST-CARD"));
    assert.ok(mail); assert.match(mail.text, /service@example\.com/); assert.match(mail.text, /源头订单编号：TEST-16688/); assert.match(mail.text, /联系售后时，请提供以上源头订单编号/); assert.match(mail.html, /源头订单编号：/); assert.match(mail.html, /TEST-16688/); assert.doesNotMatch(mail.text, /3557785836/);
    const catalog = await call("/api/admin/catalog", undefined, session);
    assert.ok(!catalog.data.products.some(item => item.key === "plusAccount"));
  });

  await t.test("69 元 Plus 老号对应指定货源和售后", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const account = await seedHistoricalGptOrder({ product: "gpt", planId: "plus15Day", email: "plus15@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() }, "GPT · Plus 老号（15 天质保）", 6900);
    assert.equal(account.amountCents, 6900);
    await call("/api/admin/update", { id: account.id, action: "confirm" }, session);
    assert.equal((await call("/api/admin/supplier-deliver", { id: account.id, expectedGoodsNo:"G94215456", expectedCents:4065 }, session)).status, 200);
    assert.equal(supplierGoods, "G94215456");
    const mail = sentMessages.find(item => item.to === "plus15@example.com" && item.text.includes("TEST-CARD"));
    assert.ok(mail); assert.match(mail.text, /service@example\.com/); assert.match(mail.text, /源头订单编号：TEST-16688/); assert.match(mail.text, /联系售后时，请提供以上源头订单编号/); assert.match(mail.html, /源头订单编号：/); assert.match(mail.html, /TEST-16688/); assert.match(mail.text, /https:\/\/2fa\.fun\//); assert.match(mail.text, /请勿换绑/); assert.match(mail.text, /部分账号重置次数以实际库存为准/);
    const catalog = await call("/api/admin/catalog", undefined, session);
    assert.ok(!catalog.data.products.some(item => item.key === "plus15Day"));
    const original={product:"gpt",planId:"plus15Day",email:"old-plus@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()};
    const old=await seedHistoricalGptOrder(original, "GPT · Plus 老号（15 天质保）", 6900);
    const oldHash=createHash("sha256").update(JSON.stringify(["gpt",old.title,7200,original.email,original.method])).digest("hex");
    await db.prepare("UPDATE orders SET amountCents=7200,inputHash=? WHERE id=?").bind(oldHash,old.id).run();
    assert.equal((await call("/api/orders",original)).data.amountCents,7200);
    await call("/api/admin/update",{id:old.id,action:"confirm"},session);
    await db.prepare("INSERT INTO supplier_fulfillment(orderId,state,tradeNo,card,instruction,updatedAt) VALUES(?,'ready','HISTORY-OLD','HISTORY-CARD','旧货源说明',?)").bind(old.id,Date.now()).run();
    const before=supplierPurchases;assert.equal((await call("/api/admin/supplier-deliver",{id:old.id},session)).status,200);assert.equal(supplierPurchases,before);
    const history=sentMessages.findLast(x=>x.to==="old-plus@example.com");assert.match(history.text,/旧货源说明/);assert.doesNotMatch(history.text,/部分账号重置次数以实际库存为准/);
  });

  await t.test("新号有库存也禁止直接采购", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const account = (await createHistorical("/api/orders", { product: "muse", planId: "warranty", email: "direct-buyer@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() })).data;
    await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt) VALUES(?,?,?,?,?,?)").bind("direct-test", "muse-7day", "direct-stock", "direct-hash", "direct-stock-order", Date.now()).run();
    const before = supplierPurchases;
    assert.equal((await call("/api/admin/supplier-preview", { id: account.id, directPurchase: true }, session)).status, 409);
    await call("/api/admin/update", { id: account.id, action: "confirm" }, session);
    assert.equal((await call("/api/admin/supplier-preview", { id: account.id }, session)).data.inventory, true);
    emptyGoods.add("G37376813"); emptyGoods.add("G27467630");
    assert.equal((await call("/api/admin/supplier-preview", { id: account.id, directPurchase: true }, session)).status, 409);
    assert.equal(supplierPurchases, before);
    emptyGoods.delete("G37376813"); emptyGoods.delete("G27467630");
    assert.equal((await call("/api/admin/supplier-preview",{id:account.id,directPurchase:true},session)).status,409);
    assert.equal((await call("/api/admin/supplier-deliver",{id:account.id,directPurchase:true},session)).status,409);
    assert.equal(supplierPurchases,before);
    await db.prepare("DELETE FROM inventory_cards WHERE id=?").bind("direct-test").run();
  });

  await t.test("导入已购库存后优先发货，重复导入和发货不重复使用", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    assert.equal((await call("/api/admin/inventory-import", { tradeNo: "INVENTORY-ORDER" })).status, 401);
    assert.equal((await call("/api/admin/inventory-import", { tradeNo: "INVENTORY-ORDER" }, session)).data.added, 1);
    assert.equal((await call("/api/admin/inventory-import", { tradeNo: "INVENTORY-ORDER" }, session)).data.added, 0);
    const account = (await createHistorical("/api/orders", { product: "muse", email: "stock-buyer@example.com", method: "alipay", acceptedTerms: true, requestId: randomUUID() })).data;
    await call("/api/admin/update", { id: account.id, action: "confirm" }, session);
    const before = supplierPurchases;
    assert.equal((await call("/api/admin/supplier-deliver", { id: account.id,expectedInventory:true,expectedGoodsNo:"owner:museWarranty" }, session)).status, 200);
    assert.equal(supplierPurchases, before);
    assert.equal((await call("/api/admin/inventory", undefined, session)).data.available, 0);
    const history = await call(`/api/admin/delivery-history?orderId=${account.id}`, undefined, session);
    assert.equal(history.data.history[0].state, "sent");
    assert.match(history.data.history[0].text, /stock@example.com/);
    assert.equal((await call("/api/admin/supplier-deliver", { id: account.id }, session)).status, 409);
  });

  await t.test("小程序凭工作台密码登录，令牌可用且不能绕过跨站限制", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const native = (path, method, data, headers = {}) => mf.dispatchFetch(`https://shop.example/api/admin/${path}`, { method, headers: { "Content-Type": "application/json", ...headers }, body: data ? JSON.stringify(data) : undefined });
    assert.equal((await native("mini-login", "POST", { password }, { Origin: "https://evil.example" })).status, 403);
    const login = await native("mini-login", "POST", { password }); assert.equal(login.status, 200);
    const token = (await login.json()).session; assert.match(token, /^[a-f0-9]{64}$/);
    assert.equal((await native("orders", "GET", undefined, { Authorization: `Bearer ${token}` })).status, 200);
    assert.equal((await native("logout", "POST", {}, { Authorization: `Bearer ${token}`, Origin: "https://evil.example" })).status, 403);
    assert.equal((await native("logout", "POST", {}, { Authorization: `Bearer ${token}` })).status, 200);
    assert.equal((await native("orders", "GET", undefined, { Authorization: `Bearer ${token}` })).status, 401);
  });

  await t.test("微信商店无 Origin 请求可下单，重试不重复创建且跨站请求仍被拒绝", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const payload = { product: "muse", email: "mini@example.com", method: "wechat", acceptedTerms: true, requestId: randomUUID() };
    const native = (origin) => mf.dispatchFetch("https://shop.example/api/orders", { method: "POST", headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(payload) });
    assert.equal((await native("https://evil.example")).status, 403);
    const first = await native(); assert.equal(first.status, 201); const order = await first.json();
    const second = await native(); assert.equal(second.status, 200); assert.equal((await second.json()).id, order.id);
    const lookup = await mf.dispatchFetch("https://shop.example/api/orders/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: order.id, token: order.token }) });
    assert.equal(lookup.status, 200);
  });

  await t.test("Token 手工充值不触发货源采购，保留历史采购记录", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const order=(await call("/api/orders",{product:"muse-token",planId:"10",inviteCode:"TEST-INVITE",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:order.id,action:"confirm"},session);
    const before=supplierPurchases;
    assert.equal((await call("/api/admin/token-quote",{id:order.id},session)).status,410);
    assert.equal((await call("/api/admin/token-purchase",{id:order.id,expectedCents:1030},session)).status,410);
    assert.equal(supplierPurchases,before);
    assert.equal((await call("/api/admin/update",{id:order.id,action:"complete",checked:true},session)).status,200);
    const old=(await call("/api/orders",{product:"muse-token",planId:"10",inviteCode:"HISTORY",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:old.id,action:"confirm"},session);
    await db.prepare("INSERT INTO supplier_fulfillment(orderId,state,tradeNo,card,updatedAt) VALUES(?,'ready','HISTORY-TEST','test-card',?)").bind(old.id,Date.now()).run();
    const history=await call("/api/admin/token-purchase",{id:old.id},session);assert.equal(history.status,200);assert.equal(history.data.card,"test-card");assert.equal(supplierPurchases,before);
  });

  await t.test("同邮箱订单时间线只对管理员开放且回复绑定订单邮箱", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const input={product:"muse",email:"timeline@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID()};
    const first=(await call("/api/orders",input)).data;
    const second=(await call("/api/orders",{...input,requestId:randomUUID()})).data;
    assert.equal((await call("/api/admin/customer-timeline",{id:first.id})).status,401);
    const timeline=await call("/api/admin/customer-timeline",{id:first.id},session);
    assert.equal(timeline.status,200);assert.equal(timeline.data.orders.length,2);assert.equal(timeline.data.messages[1].matchedOrder,null);
    const reply=await call("/api/admin/customer-reply",{id:first.id,messageId:"mail1",message:"hello",requestId:randomUUID()},session);
    assert.equal(reply.status,200);assert.equal(sentMessages.at(-1).email,"timeline@example.com");
    assert.notEqual(first.id,second.id);
  });

  await t.test("半价代充使用新货源及其说明", async () => {
    const o=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceTopup",email:"topup-new@example.com",method:"wechat",eligibleConfirmed:true,acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:o.id,action:"confirm"},session);
    const quote=(await call("/api/admin/supplier-preview",{id:o.id},session)).data;assert.equal(quote.goodsNo,"G17614190");
    assert.equal((await call("/api/admin/supplier-deliver",{id:o.id,expectedGoodsNo:quote.goodsNo,expectedCents:5850},session)).status,200);
    assert.equal(supplierGoods,"G17614190");const mail=sentMessages.find(x=>x.to==="topup-new@example.com");assert.match(mail.text,/Free 状态/);assert.match(mail.text,/example.com\/redeem/);assert.doesNotMatch(mail.text,/shuwang\.space/);
  });
  await t.test("统一库存按货源编号保存并对对应商品优先发货", async () => {
    const imported=await call("/api/admin/inventory-import",{tradeNo:"GPT-STOCK"},session);assert.equal(imported.status,200);assert.equal(imported.data.linked,true);
    const unknown=await call("/api/admin/inventory-import",{tradeNo:"OTHER-STOCK"},session);assert.equal(unknown.status,200);assert.equal(unknown.data.linked,false);
    const o=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email:"stockbuyer@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:o.id,action:"confirm"},session);
    assert.equal((await call("/api/admin/supplier-preview",{id:o.id},session)).data.inventory,true);
    const before=supplierPurchases;assert.equal((await call("/api/admin/supplier-deliver",{id:o.id,expectedInventory:true},session)).status,200);assert.equal(supplierPurchases,before);
    const mail=sentMessages.find(x=>x.to==="stockbuyer@example.com");assert.match(mail.text,/1–3 个月随机/);assert.match(mail.text,/不含 Plus 订阅/);
    assert.equal((await db.prepare("SELECT orderId FROM inventory_cards WHERE card=?").bind("other-stock-card").first()).orderId,null);
  });
  await t.test("资格账号按库存切换货源且报价变化不采购", async () => {
    const make = async () => { const o=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email:"fallback@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID()})).data; assert.equal((await call("/api/admin/update",{id:o.id,action:"confirm"},session)).status,200); return o; };
    const order=await make(); supplierStock=1; emptyGoods=new Set();
    const first=await call("/api/admin/supplier-preview",{id:order.id},session); assert.equal(first.data.goodsNo,"G95786160");
    emptyGoods.add("G95786160");
    const second=await call("/api/admin/supplier-preview",{id:order.id},session); assert.equal(second.data.goodsNo,"G88655555");
    const before=supplierPurchases;
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id,expectedGoodsNo:first.data.goodsNo,expectedCents:310},session)).status,409);
    assert.equal(supplierPurchases,before);
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id,expectedGoodsNo:second.data.goodsNo,expectedCents:310},session)).status,200);
    assert.equal(supplierGoods,"G88655555"); assert.equal(supplierPurchases,before+1);
    const booked=await db.prepare("SELECT goodsNo,costCents FROM order_procurement_cost WHERE orderId=?").bind(order.id).first();assert.equal(booked.goodsNo,"G88655555");assert.equal(booked.costCents,310);
    emptyGoods=new Set();
    const primary=await make();assert.equal((await call("/api/admin/supplier-deliver",{id:primary.id,expectedGoodsNo:"G95786160",expectedCents:310},session)).status,200);
    assert.equal(supplierGoods,"G95786160");assert.match(sentMessages.filter(x=>x.to==="fallback@example.com").at(-1).text,/1–3 个月随机/);
    supplierStock=10;
  });
  await t.test("兼容货源按单件报价排序，确认后价格变化不会采购", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const order=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email:"price-sort@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:order.id,action:"confirm"},session);supplierStock=10;emptyGoods.clear();
    supplierQuotePrices=new Map([["G95786160",8],["G88655555",6],["G75777360",5],["G63757710",7]]);
    const ranked=await call("/api/admin/catalog-suppliers",{key:"halfPriceAccountOneMonth"},session);assert.equal(ranked.data.items[0].goodsNo,"G75777360");assert.equal(ranked.data.items[0].priority,"首选");
    const before=supplierPurchases, q=await call("/api/admin/supplier-preview",{id:order.id,directPurchase:true},session);
    assert.equal(q.status,200);assert.equal(q.data.goodsNo,"G75777360");assert.equal(q.data.total,5);
    supplierQuotePrices.set("G88655555",4);
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id,directPurchase:true,expectedGoodsNo:q.data.goodsNo,expectedCents:500},session)).status,409);assert.equal(supplierPurchases,before);
    supplierStock=null;assert.equal((await call("/api/admin/supplier-preview",{id:order.id,directPurchase:true},session)).status,409);assert.equal(supplierPurchases,before);supplierStock=10;
    supplierQuoteErrors.set("G95786160",{code:0,msg:"签名无效"});assert.equal((await call("/api/admin/supplier-preview",{id:order.id,directPurchase:true},session)).status,409);assert.equal(supplierPurchases,before);
    supplierQuoteErrors.clear();const updated=(await call("/api/admin/supplier-preview",{id:order.id,directPurchase:true},session)).data;
    assert.equal(updated.goodsNo,"G88655555");assert.equal((await call("/api/admin/supplier-deliver",{id:order.id,directPurchase:true,expectedGoodsNo:updated.goodsNo,expectedCents:400},session)).status,200);assert.equal(supplierGoods,"G88655555");assert.equal(supplierPurchases,before+1);
    supplierQuotePrices.clear();supplierStock=10;
  });

  await t.test("已有库存按实际成本排序并记录成本", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const insert=async (id,product,cost) => db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,instruction,costCents,createdAt) VALUES(?,?,?,?,?,?,?,?)").bind(id,product,id,id,id,"测试教程",cost,Date.now()).run();
    await insert("sort-stock-a","gpt:G95786160",500);
    const order=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email:"inventory-sort@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:order.id,action:"confirm"},session);const before=supplierPurchases;
    assert.equal((await call("/api/admin/supplier-preview",{id:order.id},session)).data.goodsNo,"G95786160");
    await insert("sort-stock-c","gpt:G75777360",200);
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id,expectedInventory:true,expectedGoodsNo:"G95786160"},session)).status,409);
    const preview=await call("/api/admin/supplier-preview",{id:order.id},session);assert.equal(preview.data.goodsNo,"G75777360");
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id,expectedInventory:true,expectedGoodsNo:"G75777360"},session)).status,200);assert.equal(supplierPurchases,before);
    const item=await db.prepare("SELECT inventoryId FROM supplier_fulfillment WHERE orderId=?").bind(order.id).first();assert.equal(item.inventoryId,"sort-stock-c");
    const cost=await db.prepare("SELECT costCents FROM order_procurement_cost WHERE orderId=?").bind(order.id).first();assert.equal(cost.costCents,200);
    await db.prepare("DELETE FROM inventory_cards WHERE id='sort-stock-a'").run();
  });

  await t.test("资格账号使用正确的备选库存并防止重复或错发", async () => {
    const imported=await call("/api/admin/inventory-import",{tradeNo:"GPT-BACKUP-STOCK"},session);
    assert.equal(imported.status,200);assert.equal(imported.data.linked,true);
    supplierQuoteErrors.set("G95786160",{code:0,msg:"询价暂不可用"});
    const make=async email=>{const o=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email,method:"wechat",acceptedTerms:true,requestId:randomUUID()})).data;assert.equal((await call("/api/admin/update",{id:o.id,action:"confirm"},session)).status,200);return o;};
    const a=await make("backup-stock-a@example.com"),b=await make("backup-stock-b@example.com");
    const preview=await call("/api/admin/supplier-preview",{id:a.id},session);
    assert.equal(preview.status,200);assert.equal(preview.data.inventory,true);assert.equal(preview.data.goodsNo,"G88655555");assert.equal(preview.data.supplierName,"lzz_ai小铺");
    const before=supplierPurchases;
    const wrong=await call("/api/admin/supplier-deliver",{id:a.id,expectedInventory:true,expectedGoodsNo:"G95786160"},session);
    assert.equal(wrong.status,409);assert.equal(supplierPurchases,before);
    const results=await Promise.all([a,b].map(o=>call("/api/admin/supplier-deliver",{id:o.id,expectedInventory:true,expectedGoodsNo:"G88655555"},session)));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(supplierPurchases,before);
    const assigned=await db.prepare("SELECT orderId,product FROM inventory_cards WHERE tradeNo='GPT-BACKUP-STOCK'").first();
    assert.equal(assigned.product,"gpt:G88655555");assert.ok([a.id,b.id].includes(assigned.orderId));
    const actual=assigned.orderId===a.id ? "backup-stock-a@example.com" : "backup-stock-b@example.com";
    const mail=sentMessages.findLast(x=>x.to===actual);assert.match(mail.text,/请使用电脑登录/);assert.doesNotMatch(mail.text,/1–3 个月随机/);
    const cost=await db.prepare("SELECT goodsNo,supplierName,costCents FROM order_procurement_cost WHERE orderId=?").bind(assigned.orderId).first();assert.equal(cost.goodsNo,"G88655555");assert.equal(cost.supplierName,"lzz_ai小铺");assert.equal(cost.costCents,null);
    supplierQuoteErrors.clear();
  });
  await t.test("仅缺货或下架切换备选，未知询价错误不会采购", async () => {
    const make=async email=>{const o=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email,method:"wechat",acceptedTerms:true,requestId:randomUUID()})).data;await call("/api/admin/update",{id:o.id,action:"confirm"},session);return o;};
    supplierStock=1;
    supplierQuoteErrors.set("G95786160",{code:0,msg:"签名无效"});
    const blocked=await make("quote-error@example.com"),before=supplierPurchases;
    const failure=await call("/api/admin/supplier-preview",{id:blocked.id},session);
    assert.equal(failure.status,409);assert.match(failure.data.message,/G95786160/);assert.equal(supplierPurchases,before);
    assert.equal((await call("/api/admin/supplier-deliver",{id:blocked.id},session)).status,409);assert.equal(supplierPurchases,before);
    assert.equal((await call("/api/availability")).data.stock.halfPriceAccountOneMonth,undefined);
    supplierQuoteErrors.set("G95786160",{code:0,msg:"商品已下架"});
    supplierQuoteErrors.set("G88655555",{code:0,msg:"库存不足"});
    assert.equal((await call("/api/availability")).data.stock.halfPriceAccountOneMonth,undefined);
    const next=await make("last-supplier@example.com"),quote=await call("/api/admin/supplier-preview",{id:next.id},session);
    assert.equal(quote.status,200);assert.equal(quote.data.goodsNo,"G75777360");
    assert.equal((await call("/api/admin/supplier-deliver",{id:next.id,expectedGoodsNo:"G75777360",expectedCents:310},session)).status,200);
    assert.equal(supplierGoods,"G75777360");assert.equal(supplierPurchases,before+1);assert.match(sentMessages.findLast(x=>x.to==="last-supplier@example.com").text,/旧货源教程/);
    const noGuide=await make("missing-guide@example.com");supplierNoInstructions=true;
    assert.equal((await call("/api/admin/supplier-deliver",{id:noGuide.id,expectedGoodsNo:"G75777360",expectedCents:310},session)).status,409);
    assert.equal((await call("/api/admin/supplier-deliver",{id:noGuide.id},session)).status,409);assert.equal(supplierPurchases,before+2);assert.ok(!sentMessages.some(x=>x.to==="missing-guide@example.com"));
    supplierNoInstructions=false;
    supplierQuoteErrors.set("G75777360",{code:0,msg:"货源商品不存在或已下架"});
    const fourth=await make("fourth-supplier@example.com"), fourthQuote=await call("/api/admin/supplier-preview",{id:fourth.id},session);
    assert.equal(fourthQuote.status,200);assert.equal(fourthQuote.data.goodsNo,"G63757710");
    assert.equal((await call("/api/admin/supplier-deliver",{id:fourth.id,expectedGoodsNo:"G63757710",expectedCents:310},session)).status,200);
    assert.equal(supplierGoods,"G63757710");
    supplierQuoteErrors.clear();supplierStock=10;
  });

  await t.test("新增半价资格备选货源使用专属教程", async () => {
    supplierStock=1;emptyGoods=new Set(["G95786160","G88655555","G75777360"]);
    const o=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email:"new-backup@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:o.id,action:"confirm"},session);
    const quote=await call("/api/admin/supplier-preview",{id:o.id},session);assert.equal(quote.data.goodsNo,"G63757710");
    const before=supplierPurchases;assert.equal((await call("/api/admin/supplier-deliver",{id:o.id,expectedGoodsNo:"G63757710",expectedCents:310},session)).status,200);
    assert.equal(supplierGoods,"G63757710");assert.equal(supplierPurchases,before+1);
    const mail=sentMessages.findLast(x=>x.to==="new-backup@example.com");assert.match(mail.text,/Dora Card/);assert.match(mail.text,/4361/);assert.match(mail.text,/Go 试用号/);
    const cost=await db.prepare("SELECT goodsNo,supplierName,costCents FROM order_procurement_cost WHERE orderId=?").bind(o.id).first();assert.equal(cost.goodsNo,"G63757710");assert.equal(cost.costCents,310);
    assert.equal((await call("/api/admin/supplier-deliver",{id:o.id},session)).status,409);assert.equal(supplierPurchases,before+1);
    emptyGoods.clear();supplierStock=10;
  });
  await t.test("GPT Plus 成品号按独立货源、售价和教程发货", async () => {
    const o=(await createHistorical("/api/orders",{product:"gpt",planId:"vietnamPlus30",email:"vietnam-test@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID()})).data;
    assert.equal(o.amountCents,10800);assert.equal(o.title,"GPT Plus 成品号质保35天");
    const original = { product: "gpt", planId: "vietnamPlus30", email: "vietnam-original@example.com", method: "wechat", acceptedTerms: true, requestId: randomUUID() };
    const previous = await seedHistoricalGptOrder(original, "GPT · 越南实卡 Plus 成品号（30 天质保）", 7900);
    const retry = await call("/api/orders", original);
    assert.equal(retry.status, 200);
    assert.equal(retry.data.id, previous.id);
    assert.equal(retry.data.amountCents, 7900);
    assert.equal((await call("/api/admin/supplier-preview",{id:o.id},session)).status,409);
    await call("/api/admin/update",{id:o.id,action:"confirm"},session);
    const before=supplierPurchases,quote=await call("/api/admin/supplier-preview",{id:o.id},session);assert.equal(quote.data.goodsNo,"G82369242");assert.equal(quote.data.total,60.6);
    assert.equal((await call("/api/admin/supplier-deliver",{id:o.id,expectedGoodsNo:"G82369242",expectedCents:6060},session)).status,200);
    assert.equal(supplierGoods,"G82369242");const mail=sentMessages.findLast(x=>x.to==="vietnam-test@example.com");assert.match(mail.text,/一次性 Gmail/);assert.match(mail.text,/2FA 原始密钥/);assert.doesNotMatch(mail.text,/20 分钟内完成兑换/);
    assert.equal((await call("/api/admin/supplier-deliver",{id:o.id},session)).status,409);assert.equal(supplierPurchases,before+1);
    const cost=await db.prepare("SELECT goodsNo,costCents FROM order_procurement_cost WHERE orderId=?").bind(o.id).first();assert.equal(cost.goodsNo,"G82369242");assert.ok(cost.costCents>0);
  });
  await t.test("代理仅管理员可创建，凭据不出现在管理列表中", async context => {
    await db.prepare("DELETE FROM rate_limits").run();
    const payload={name:"测试代理",password:"ExamplePassword-2026"};
    assert.equal((await call("/api/admin/agent-create",payload)).status,401);
    assert.equal((await call("/api/admin/owner-withdrawals")).status,401);
    assert.equal((await call("/api/admin/owner-withdrawals",undefined,session)).status,200);
    const created=await call("/api/admin/agent-create",payload,session);assert.equal(created.status,201);
    const list=await call("/api/admin/agents",undefined,session);assert.equal(list.status,200);
    assert.ok(list.data.agents.some(a=>a.id===created.data.id));
    assert.doesNotMatch(JSON.stringify(list.data),/ExamplePassword|passwordHash|salt/);
    assert.equal((await call("/api/admin/agent-rule",{productKey:"museAccount",amountCents:200},session)).status,200);
    assert.equal((await call("/api/admin/agent-rule",{productKey:"bad",amountCents:1},session)).status,400);
    assert.equal((await call("/api/admin/agent-rule",{productKey:"museAccount",amountCents:999999},session)).status,400);
    const login=await call("/api/agent/login",{code:created.data.referralCode,password:payload.password});assert.equal(login.status,200);
    assert.equal((await call("/api/agent/me",undefined,login.cookie)).data.name,"测试代理");
    assert.equal((await call("/api/agent/prices")).status,401);
    const beforePrices=(await call("/api/agent/prices",undefined,login.cookie)).data.items;assert.equal(beforePrices.find(x=>x.productKey==="museAccount").commissionCents,200);
    assert.equal((await call("/api/admin/agent-rule",{productKey:"museAccount",amountCents:175},session)).status,200);
    assert.equal((await call("/api/agent/prices",undefined,login.cookie)).data.items.find(x=>x.productKey==="museAccount").commissionCents,175);
    assert.equal((await call("/api/admin/agent-rule",{productKey:"museAccount",amountCents:200},session)).status,200);
    assert.equal((await call("/api/admin/agents",undefined,login.cookie)).status,401);
    assert.equal((await call(`/api/referral?code=${created.data.referralCode}`)).data.valid,true);
    assert.equal((await call("/api/referral?code=invalid")).data.valid,false);
    const subscription={endpoint:"https://fcm.googleapis.com/fcm/send/agent-test",keys:{auth:"abcdefghijklmnop",p256dh:"a".repeat(87)}};
    assert.equal((await call("/api/agent/push-subscribe",{subscription})).status,401);
    assert.equal((await call("/api/agent/push-subscribe",{subscription},login.cookie)).status,200);
    const checkout={product:"muse",email:"referral@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID(),referralCode:created.data.referralCode};
    const orders=await Promise.all([call("/api/orders",checkout),call("/api/orders",checkout)]);assert.equal(orders[0].data.id,orders[1].data.id);
    const pushed=(await db.prepare("SELECT agentId,endpoint FROM agent_push_outbox WHERE orderId=?").bind(orders[0].data.id).all()).results;assert.equal(pushed.length,1);assert.equal(pushed[0].agentId,created.data.id);
    const attribution=await db.prepare("SELECT * FROM agent_order_attribution WHERE orderId=?").bind(orders[0].data.id).first();assert.equal(attribution.agentId,created.data.id);assert.equal(attribution.commissionCents,200);
    const adminOrder=(await call(`/api/admin/orders?q=${orders[0].data.code}`,undefined,session)).data.orders.find(o=>o.id===orders[0].data.id);
    assert.equal(adminOrder.agentId,created.data.id);assert.equal(adminOrder.agentName,"测试代理");assert.equal(adminOrder.commissionCents,200);assert.ok(adminOrder.commissionRuleVersion>0);
    assert.equal((await call("/api/agent/orders")).status,401);
    const agentOrders=await call("/api/agent/orders",undefined,login.cookie);assert.equal(agentOrders.status,200);
    assert.ok(agentOrders.data.orders.some(order=>order.code===orders[0].data.code));
    assert.doesNotMatch(JSON.stringify(agentOrders.data),/referral@example.com|tokenHash|passwordHash/);
    const second=await call("/api/admin/agent-create",{name:"另一位代理",password:"AnotherPassword-2026"},session);
    const secondLogin=await call("/api/agent/login",{code:second.data.referralCode,password:"AnotherPassword-2026"});
    assert.equal((await call("/api/agent/push-subscribe",{subscription},secondLogin.cookie)).status,409);
    assert.equal((await call("/api/agent/push-test",{endpoint:subscription.endpoint},secondLogin.cookie)).status,404);
    const secondOrders=await call("/api/agent/orders",undefined,secondLogin.cookie);
    assert.equal(secondOrders.data.orders.length,0);
    const unset=(await call("/api/orders",{product:"muse-token",planId:"10",inviteCode:"TEST",email:"new@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID(),referralCode:second.data.referralCode})).data;
    const secondAfter=(await call("/api/agent/orders",undefined,secondLogin.cookie)).data.orders;
    assert.equal(secondAfter.find(order=>order.code===unset.code).ruleVersion,0);
    assert.ok(!(await call("/api/agent/orders",undefined,login.cookie)).data.orders.some(order=>order.code===unset.code));
    const detailUrl=`/api/admin/agent-orders?agentId=${created.data.id}`;
    assert.equal((await call(detailUrl)).status,401);
    assert.equal((await call(detailUrl,undefined,login.cookie)).status,401);
    const details=await call(detailUrl,undefined,session);
    assert.equal(details.status,200);assert.equal(details.data.orders.length,1);assert.equal(details.data.orders[0].code,orders[0].data.code);
    assert.equal(details.data.orders[0].settlement,"awaiting");assert.doesNotMatch(JSON.stringify(details.data),/passwordHash|tokenHash/);
    assert.equal((await call(`/api/admin/agent-orders?agentId=${second.data.id}`,undefined,session)).data.orders[0].settlement,"unconfigured");
    const summary=(await call("/api/admin/agents",undefined,session)).data.agents.find(a=>a.id===created.data.id);
    assert.equal(summary.orderCount,1);assert.equal(summary.completedOrderCount,0);
    assert.equal((await call("/api/agent/balance",undefined,login.cookie)).data.availableCents,0);
    assert.equal((await call("/api/admin/update",{id:orders[0].data.id,action:"confirm"},session)).status,200);
    assert.equal((await call("/api/agent/balance",undefined,login.cookie)).data.availableCents,0);
    assert.equal((await call("/api/admin/update",{id:orders[0].data.id,action:"complete",checked:true,delivery:{email:"example@example.com",password:"fake",codeUrl:"https://example.com/code"}},session)).status,200);
    const notMatured=(await call("/api/agent/balance",undefined,login.cookie)).data;
    assert.equal(notMatured.availableCents,0);assert.equal(notMatured.pendingCents,200);
    assert.equal((await call(detailUrl,undefined,session)).data.orders[0].settlement,"pending");
    assert.equal((await call("/api/agent/orders",undefined,login.cookie)).data.orders[0].commissionState,"pending");
    await db.prepare("UPDATE orders SET paidAt=?,completedAt=? WHERE id=?").bind(Date.now()-3*86400000,Date.now()-3*86400000,orders[0].data.id).run();
    await db.prepare("UPDATE agent_ledger SET availableAt=? WHERE orderId=?").bind(Date.now()-86400000,orders[0].data.id).run();
    assert.equal((await call("/api/agent/balance",undefined,login.cookie)).data.availableCents,200);
    assert.equal((await call("/api/admin/agent-delete",{id:created.data.id,status:"active",confirmed:true},session)).status,409);
    assert.equal((await call("/api/agent/me",undefined,login.cookie)).status,200);
    const form=new FormData();form.set("method","alipay");form.set("expectedAgentId",created.data.id);form.set("image",new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0,0,0,0,0])],{type:"image/png"}),"code.png");
    // Exercise the ledger race with independent, already verified sessions.
    const authorize=async cookie=>{
      const key=createHash("sha256").update(cookie.split("=")[1]).digest("hex");
      await db.prepare("UPDATE agent_sessions SET payoutUntil=?,uploadUntil=? WHERE hash=?").bind(Date.now()+300000,Date.now()+300000,key).run();
    };
    const alt=createHash("sha256").update(randomUUID()).digest("hex");
    await db.prepare("INSERT INTO agent_sessions(hash,agentId,expiresAt) VALUES(?,?,?)").bind(createHash("sha256").update(alt).digest("hex"),created.data.id,Date.now()+300000).run();
    const altCookie="agent_session="+alt;
    await authorize(altCookie);
    await authorize(login.cookie);
    await authorize(secondLogin.cookie);
    const encoded=new Request("https://shop.example/api/agent/payout-code",{method:"POST",body:form});
    const uploaded=await mf.dispatchFetch("https://shop.example/api/agent/payout-code",{method:"POST",headers:{Origin:"https://shop.example",Cookie:login.cookie,"Content-Type":encoded.headers.get("Content-Type")},body:await encoded.arrayBuffer()});assert.equal(uploaded.status,200);const payoutCodeId=(await uploaded.json()).id;
    assert.equal((await call("/api/agent/withdrawals",{amountCents:1,requestId:randomUUID(),expectedAgentId:second.data.id,payoutCodeId},secondLogin.cookie)).status,409);
    const requestA={amountCents:150,requestId:randomUUID(),expectedAgentId:created.data.id,payoutCodeId}, requestB={amountCents:150,requestId:randomUUID(),expectedAgentId:created.data.id,payoutCodeId};
    const withdrawals=await Promise.all([call("/api/agent/withdrawals",requestA,login.cookie),call("/api/agent/withdrawals",requestB,altCookie)]);
    assert.deepEqual(withdrawals.map(item=>item.status).sort(),[200,409]);
    const winner=withdrawals[0].status===200?requestA:requestB;
    await authorize(login.cookie);
    assert.equal((await call("/api/agent/withdrawals",winner,login.cookie)).status,200);
    const lookup="/api/agent/withdrawals?requestId="+winner.requestId;
    const recovered=(await call(lookup,undefined,login.cookie)).data;
    assert.equal(recovered.requestId,winner.requestId);
    assert.deepEqual(recovered.withdrawals.map(row=>row.id),[withdrawals.find(item=>item.status===200).data.withdrawal.id]);
    assert.deepEqual((await call(lookup,undefined,secondLogin.cookie)).data.withdrawals,[]);
    assert.equal((await call("/api/agent/withdrawals?requestId=bad",undefined,login.cookie)).status,400);
    const balances=(await call("/api/agent/balance",undefined,login.cookie)).data;
    assert.equal(balances.availableCents,50);assert.equal(balances.reservedCents,150);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM agent_ledger WHERE orderId=?").bind(orders[0].data.id).first()).n,1);
    const otherAdmin=(await call("/api/admin/login",{password})).cookie;
    assert.equal((await call("/api/admin/owner-withdrawals",undefined,otherAdmin)).status,200);
    assert.equal((await call("/api/admin/logout",{},otherAdmin)).status,200);
    assert.equal((await call("/api/admin/owner-withdrawals",undefined,otherAdmin)).status,401);
    await authorize(login.cookie);
    const withdrawal=(await call("/api/agent/withdrawals",winner,login.cookie)).data.withdrawal;
    assert.equal((await call("/api/admin/withdrawal-count",undefined,session)).data.count,1);
    assert.equal((await mf.dispatchFetch(`https://shop.example/api/admin/owner-payout-code?withdrawalId=${withdrawal.id}`,{headers:{Cookie:login.cookie}})).status,401);
    const codeResponse=await mf.dispatchFetch(`https://shop.example/api/admin/owner-payout-code?withdrawalId=${withdrawal.id}`,{headers:{Cookie:session}});assert.equal(codeResponse.status,200);assert.equal(codeResponse.headers.get("content-type"),"image/png");
    const ownerRows=(await call("/api/admin/owner-withdrawals",undefined,session)).data.withdrawals;assert.equal(ownerRows.find(x=>x.id===withdrawal.id).payoutMethod,"alipay");
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM withdrawal_notice_outbox WHERE withdrawalId=?").bind(withdrawal.id).first()).n,1);
    for (let i=0;i<20 && !sentMessages.some(m=>m.subject?.includes("代理提现申请：测试代理"));i++) await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(sentMessages.filter(m=>m.subject?.includes("代理提现申请：测试代理")).length,1);
    assert.match(sentMessages.find(m=>m.subject?.includes("代理提现申请：测试代理")).text,/支付宝/);
    assert.doesNotMatch(sentMessages.find(m=>m.subject?.includes("代理提现申请：测试代理")).text,/data:image/);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"approve"},login.cookie)).status,401);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"approve"},session)).status,200);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"begin_payout"},session)).status,409);
    await db.prepare("UPDATE agent_withdrawals SET dueAt=? WHERE id=?").bind(Date.now()-1,withdrawal.id).run();
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"mark_paid",paymentReference:"TEST-REFERENCE-1"},session)).status,409);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"begin_payout"},session)).status,200);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"begin_payout"},session)).status,409);
    assert.equal((await call("/api/admin/owner-commission-action",{orderId:orders[0].data.id,action:"hold",reason:"正在核实此订单的退款情况",requestId:randomUUID()},session)).status,409);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"reject"},session)).status,409);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"mark_paid",paymentReference:"TEST-REFERENCE-1"},session)).status,200);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"mark_paid",paymentReference:"TEST-REFERENCE-1"},session)).status,200);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"mark_paid",paymentReference:"OTHER-REFERENCE"},session)).status,409);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:withdrawal.id,action:"reject"},session)).status,409);
    const paid=(await call("/api/agent/balance",undefined,login.cookie)).data;
    assert.equal(paid.availableCents,50);assert.equal(paid.reservedCents,0);assert.equal(paid.paidCents,150);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM withdrawal_audit WHERE withdrawalId=?").bind(withdrawal.id).first()).n,3);
    await authorize(login.cookie);
    const secondWithdrawal=(await call("/api/agent/withdrawals",{amountCents:40,requestId:randomUUID(),expectedAgentId:created.data.id,payoutCodeId},login.cookie)).data.withdrawal;
    const hold={orderId:orders[0].data.id,action:"hold",reason:"正在核实此订单的退款情况",requestId:randomUUID()};
    assert.equal((await call(`/api/admin/owner-commission?code=${orders[0].data.code}`,undefined,login.cookie)).status,401);
    assert.equal((await call(`/api/admin/owner-commission?code=${orders[0].data.code}`,undefined,session)).data.commission.state,"active");
    assert.equal((await call("/api/admin/owner-commission-action",hold,session)).status,200);
    assert.equal((await call(`/api/admin/owner-commission?code=${orders[0].data.code}`,undefined,session)).data.commission.state,"held");
    assert.equal((await call("/api/admin/owner-commission-action",hold,session)).status,200);
    const held=(await call("/api/agent/balance",undefined,login.cookie)).data;
    assert.equal(held.hasHold,true);assert.equal(held.availableCents,0);assert.equal(held.debtCents,150);assert.equal(held.reserveShortfallCents,40);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:secondWithdrawal.id,action:"approve"},session)).status,409);
    assert.equal((await call("/api/admin/owner-commission-action",{...hold,action:"release",requestId:randomUUID()},session)).status,200);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:secondWithdrawal.id,action:"approve"},session)).status,200);
    await db.prepare("UPDATE agent_withdrawals SET dueAt=? WHERE id=?").bind(Date.now()-1,secondWithdrawal.id).run();
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:secondWithdrawal.id,action:"begin_payout"},session)).status,200);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:secondWithdrawal.id,action:"mark_paid",paymentReference:"TEST-REFERENCE-1"},session)).status,409);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:secondWithdrawal.id,action:"mark_unknown"},session)).status,200);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:secondWithdrawal.id,action:"reject"},session)).status,409);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:secondWithdrawal.id,action:"release_unpaid",confirmedNoTransfer:true,verificationNote:"short"},session)).status,400);
    assert.equal((await call("/api/admin/owner-withdrawal-action",{id:secondWithdrawal.id,action:"release_unpaid",confirmedNoTransfer:true,verificationNote:"已核对双方账户记录，确认没有转账"},session)).status,200);
    assert.equal((await call("/api/agent/balance",undefined,login.cookie)).data.availableCents,50);
    const refund={...hold,action:"refund",requestId:randomUUID()};
    assert.equal((await call("/api/admin/owner-commission-action",refund,session)).status,200);
    assert.equal((await call("/api/admin/owner-commission-action",refund,session)).status,200);
    const afterRefund=(await call("/api/admin/agents",undefined,session)).data.agents.find(a=>a.id===created.data.id);assert.equal(afterRefund.completedOrderCount,0);assert.equal(afterRefund.refundedOrderCount,1);
    assert.equal((await call("/api/admin/refunded-agent-orders")).status,401);
    assert.ok((await call("/api/admin/refunded-agent-orders",undefined,session)).data.orders.some(o=>o.code===orders[0].data.code));
    const reversed=(await call("/api/agent/balance",undefined,login.cookie)).data;
    assert.equal(reversed.availableCents,0);assert.equal(reversed.debtCents,150);
    assert.equal((await call("/api/admin/owner-commission-action",{...refund,action:"release",requestId:randomUUID()},session)).status,409);
    assert.equal((await call("/api/admin/agent-rule",{productKey:"muse-token:10",amountCents:100},session)).status,200);
    const preRefund=(await call("/api/orders",{product:"muse-token",planId:"10",inviteCode:"TEST-REFUND",email:"refund@example.com",method:"wechat",acceptedTerms:true,requestId:randomUUID(),referralCode:second.data.referralCode})).data;
    assert.equal((await call("/api/admin/update",{id:preRefund.id,action:"confirm"},session)).status,200);
    assert.equal((await call("/api/admin/update",{id:preRefund.id,action:"complete",checked:true},session)).status,200);
    await db.prepare("UPDATE orders SET paidAt=?,completedAt=? WHERE id=?").bind(Date.now()-3*86400000,Date.now()-3*86400000,preRefund.id).run();
    assert.equal((await call("/api/admin/owner-commission-action",{orderId:preRefund.id,action:"refund",reason:"客户退款已经确认并需要冲正",requestId:randomUUID()},session)).status,200);
    assert.equal((await call("/api/agent/balance",undefined,secondLogin.cookie)).data.availableCents,0);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM agent_ledger WHERE orderId=?").bind(preRefund.id).first()).n,0);
    await context.test("未配置佣金的已收款订单可登记退款，仅写一次冲正记录且不动余额",async()=>{
      const lookup=async()=> (await call("/api/admin/owner-commission?code="+unset.code,undefined,session)).data.commission;
      const request={...refund,orderId:unset.id,requestId:randomUUID()};
      const send=(input=request)=>call("/api/admin/owner-commission-action",input,session);
      assert.equal((await lookup()).state,"unpaid");
      assert.equal((await send()).status,409);
      assert.equal((await call("/api/admin/update",{id:unset.id,action:"confirm"},session)).status,200);
      assert.equal((await call("/api/admin/update",{id:unset.id,action:"complete",checked:true},session)).status,200);
      const item=await lookup();
      assert.equal(item.state,"unconfigured");
      assert.equal(item.amountCents,0);
      assert.equal((await call("/api/admin/owner-commission-action",request,secondLogin.cookie)).status,401);
      for (const action of ["hold","release"]) assert.equal((await send({...request,action})).status,409);
      assert.equal((await send({...request,reason:"短"})).status,400);
      const before=(await call("/api/agent/balance",undefined,secondLogin.cookie)).data;
      assert.equal((await send()).status,200);
      assert.equal((await send()).data.replay,true);
      assert.equal((await send({...request,requestId:randomUUID()})).status,409);
      assert.equal((await lookup()).state,"refunded");
      const history=(await call("/api/agent/orders",undefined,secondLogin.cookie)).data.orders;
      assert.equal(history.find(o=>o.code===unset.code).commissionState,"refunded");
      assert.deepEqual((await call("/api/agent/balance",undefined,secondLogin.cookie)).data,before);
      assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM agent_ledger WHERE orderId=?").bind(unset.id).first()).n,0);
      assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM commission_control_audit WHERE orderId=? AND applied=1 AND stateAfter='refunded'").bind(unset.id).first()).n,1);
      assert.equal((await db.prepare("SELECT status FROM orders WHERE id=?").bind(unset.id).first()).status,"complete");
    });
    await call("/api/admin/agent-rule",{productKey:"museAccount",amountCents:400},session);
    assert.equal((await db.prepare("SELECT commissionCents FROM agent_order_attribution WHERE orderId=?").bind(orders[0].data.id).first()).commissionCents,200);
    await db.prepare("DELETE FROM rate_limits").run();
    const setRate = (rateBps, auth=session, id=created.data.id) => call("/api/admin/agent-rate",{id,productKey:"museAccount",rateBps},auth);
    assert.equal((await setRate(1250,login.cookie)).status,401);
    for (const bad of [-1,10001,0.5,"10",undefined]) assert.equal((await setRate(bad)).status,400);
    assert.equal((await setRate(500,session,"missing")).status,404);
    assert.equal((await setRate(1234)).status,200);
    const price = (await call("/api/agent/prices",undefined,login.cookie)).data.items[0];
    assert.equal(price.rateBps,1234);
    assert.equal(price.commissionCents,null);
    const direct=(await call("/api/agent/estimates",undefined,login.cookie)).data;
    assert.equal(direct.agentId,created.data.id);
    assert.deepEqual(direct.items.find(i=>i.productKey==="museAccount").rule,{mode:"percent",value:1234});
    assert.doesNotMatch(JSON.stringify(direct),/costCents|supplier|memberCents/);
    const items = (await call("/api/agent/prices",undefined,login.cookie)).data.items;
    assert.equal(items.find(p=>p.productKey==="muse-token:10").commissionCents,100);
    assert.equal((await call("/api/admin/agent-rate",{id:created.data.id,rateBps:2000},session)).status,400);
    const multi = {...checkout,quantity:3,requestId:randomUUID()};
    const placed = await call("/api/orders",multi);
    const id = placed.data.id;
    const snapshot = () => db.prepare("SELECT commissionCents FROM agent_order_commissions WHERE orderId=?").bind(id).first();
    assert.equal((await snapshot()).commissionCents,null);
    await db.prepare("UPDATE orders SET status='complete',paidAt=?,completedAt=? WHERE id=?").bind(Date.now(),Date.now(),id).run();
    const reconcile = async () => {
      assert.equal((await call("/api/agent/balance",undefined,login.cookie)).status,200);
      return db.prepare("SELECT amountCents FROM agent_ledger WHERE orderId=? AND kind='commission'").bind(id).first();
    };
    assert.equal(await reconcile(),null);
    const cost = costCents => call("/api/admin/order-cost",{id,goodsNo:"G12345678",supplierName:"测试",costCents},session);
    assert.equal((await cost(4000)).status,200);
    assert.equal((await snapshot()).commissionCents,0);
    assert.equal((await setRate(0)).status,200);
    assert.equal((await cost(1601)).status,200);
    assert.equal((await snapshot()).commissionCents,99);
    assert.equal((await reconcile()).amountCents,99);
    assert.equal((await reconcile()).amountCents,99);
    assert.equal((await setRate(null)).status,200);
    assert.equal((await call("/api/orders",multi)).data.id,id);
    assert.equal((await snapshot()).commissionCents,99);
    const next = (await call("/api/orders",{...checkout,requestId:randomUUID()})).data;
    assert.equal((await db.prepare("SELECT commissionCents FROM agent_order_commissions WHERE orderId=?").bind(next.id).first()).commissionCents,400);
    await context.test("二级专属链接按件或按一级佣金分账，只有一级入账",async teamContext=>{
      await db.prepare("DELETE FROM rate_limits").run();
      const team="/api/agent/team";
      assert.equal((await call(team,undefined,login.cookie)).status,403);
      const parent=created.data.id;
      await db.prepare("INSERT INTO agent_partners VALUES(?,?)").bind(parent,Date.now()).run();
      await db.prepare("INSERT OR REPLACE INTO agent_product_rates VALUES(?,'museAccount',4000,?)").bind(parent,Date.now()).run();
      const manage=input=>call(team,{expectedAgentId:parent,...input},login.cookie);
      const key=randomUUID();
      const newMember=await manage({action:"create",name:"二级测试",password:key});
      assert.equal(newMember.status,201);
      const member=(await call(team,undefined,login.cookie)).data.members[0];
      assert.equal(member.id,newMember.data.id);
      assert.deepEqual(newMember.data.member,member);
      const child=await call("/api/agent/login",{code:member.referralCode,password:key});
      assert.equal((await call("/api/agent/me",undefined,child.cookie)).data.role,"member");
      for (const auth of [login.cookie, child.cookie]) {
        const items=(await call("/api/agent/prices",undefined,auth)).data.items;
        const fresh=items.find(i=>i.productKey==="museAccount");
        const old=items.find(i=>i.productKey==="museOld");
        if(auth===child.cookie) {
          assert.equal(fresh.takeHomeCents,null);
          assert.equal(fresh.pendingReason,"unset");
        }
        assert.equal(fresh.priceCents,800);
        assert.match(fresh.name,/新号/);
        assert.equal(old.priceCents,1200);
        assert.match(old.name,/超稳老号/);
        assert.match(fresh.details.join(" "),/邀请 3 人.*30 亿/);
        assert.match(old.details.join(" "),/邀请 30 人.*300 亿.*封号可补/);
        assert.equal(old.available,true);
      }
      await teamContext.test("两级代理跟随店主手动销售状态，不受零库存、缺货或关闭上游影响",async()=>{
        const stock=async auth=>{
          const r=await call("/api/agent/estimates?stock=1",undefined,auth);
          assert.equal(r.status,200);
          assert.doesNotMatch(JSON.stringify(r.data),/costCents|supplier|rateBps|quoteCents/);
          assert.ok(r.data.items.every(item=>Object.keys(item).sort().join(",")==="productKey,stockStatus"));
          const statuses=Object.fromEntries(r.data.items.map(i=>[i.productKey,i.stockStatus]));
          assert.equal(statuses.museOld,"available");
          return statuses["gpt:codexPhone"];
        };
        const toggle=enabled=>call("/api/admin/product-supply",{key:"codexPhone",action:"upstream",enabled},session);
        const id=randomUUID();
        try {
          assert.equal(await stock(login.cookie),"available");
          leadxusAvailable=false;
          const plusKey="vietnamPlus30";
          const plusState=state=>call("/api/admin/product-sale-state",{key:plusKey,state},session);
          for (const state of ["normal","soldOut","paused","normal"]) {
            assert.equal((await plusState(state)).status,200);
            const expected=state==="normal"?"available":state;
            for(const auth of [login.cookie,child.cookie]){
              for(const path of ["prices","estimates?stock=1"]){
                const response=await call("/api/agent/"+path,undefined,auth);
                assert.equal(response.status,200);
                const item=response.data.items.find(p=>p.productKey==="gpt:"+plusKey);
                assert.equal(item.stockStatus,expected);
                if(path==="prices")assert.equal(item.available,state==="normal");
              }
            }
            const team=(await call("/api/agent/team",undefined,login.cookie)).data;
            assert.equal(team.products.find(p=>p.productKey==="gpt:"+plusKey).stockStatus,expected);
          }
          assert.equal(await stock(child.cookie),"available");
          await db.prepare("INSERT INTO inventory_cards(id,product,tradeNo,card,cardHash,createdAt) VALUES(?,'owner:codexPhone',?,?,?,?)").bind(id,id,id,id,Date.now()).run();
          assert.equal(await stock(child.cookie),"available");
          // Keep this stock scenario independent of the earnings tests' per-minute quota.
          await db.prepare("DELETE FROM rate_limits").run();
          const changeSale=state=>call("/api/admin/product-sale-state",{key:"codexPhone",state},session);
          for (const state of ["soldOut","paused"]) {
            assert.equal((await changeSale(state)).status,200);
            for (const auth of [login.cookie,child.cookie]) assert.equal(await stock(auth),state);
            assert.equal((await call("/api/availability")).data.stock.codexPhone,false);
          }
          assert.equal((await changeSale("normal")).status,200);
          assert.equal(await stock(child.cookie),"available");
          await db.prepare("DELETE FROM inventory_cards WHERE id=?").bind(id).run();
          leadxusAvailable=true;
          assert.equal((await toggle(false)).status,200);
          assert.equal(await stock(login.cookie),"available");
        } finally {
          leadxusAvailable=true;
          await db.prepare("DELETE FROM inventory_cards WHERE id=?").bind(id).run();
          await toggle(true);
        }
      });
      for(const route of ["balance","withdrawals","team"]) assert.equal((await call("/api/agent/"+route,undefined,child.cookie)).status,403);
      assert.equal((await call("/api/agent/withdrawals",{},child.cookie)).status,403);
      const rule={action:"rule",productKey:"museAccount",mode:"fixed",value:120,memberId:member.id};
      assert.equal((await manage({...rule,memberId:parent})).status,403);
      assert.equal((await manage({...rule,mode:"percent",value:10001})).status,400);
      const contactPath="/api/agent/support";
      const change=(expectedAgentId,wechat,qq,cookie,qr)=>call(contactPath,{expectedAgentId,wechat,qq,qr},cookie);
      assert.equal((await change(parent,"sample","",child.cookie)).status,409);
      assert.equal((await change(member.id,"","not-qq",child.cookie)).status,400);
      assert.equal((await change(parent,"sample","",login.cookie)).status,200);
      const referral=async()=> (await call("/api/referral?code="+member.referralCode)).data.support;
      assert.equal((await referral()).wechat,"sample");
      assert.equal((await change(member.id,"member_test","1234567",child.cookie,"bad")).status,400);
      const jpeg=Buffer.from([255,216,255,224,1,2,3,255,217]);
      const uploaded=await change(member.id,"","",child.cookie,jpeg.toString("base64"));
      assert.equal(uploaded.status,200);
      const url="https://shop.example/api/support-qr?key="+uploaded.data.qrKey;
      assert.deepEqual(Buffer.from(await (await mf.dispatchFetch(url)).arrayBuffer()),jpeg);
      assert.equal((await change(member.id,"member_test","1234567",child.cookie)).status,200);
      assert.equal((await referral()).qrKey,uploaded.data.qrKey);
      assert.equal((await change(member.id,"member_test","1234567",child.cookie,null)).status,200);
      assert.equal((await mf.dispatchFetch(url)).status,404);
      assert.equal((await referral()).qq,"1234567");
      const place=async(mode,value,cost)=>{
        const saved=await manage({...rule,mode,value});
        assert.equal(saved.status,200);
        assert.deepEqual(saved.data.rules,[{memberId:member.id,productKey:rule.productKey,mode,value}]);
        const input={...checkout,referralCode:member.referralCode,requestId:randomUUID(),quantity:2};
        const order=(await call("/api/orders",input)).data;
        assert.equal((await call("/api/orders",input)).data.id,order.id);
        assert.equal(order.support.wechat,"member_test");
        for(const cookie of [login.cookie,child.cookie]){
          const pending=(await call("/api/agent/orders",undefined,cookie)).data.orders.find(row=>row.code===order.code);
          assert.equal(pending.commissionCents,null);
          assert.equal(pending.memberCents,undefined);
          assert.equal(pending.commissionState,"awaiting");
        }
        const get=()=>db.prepare("SELECT * FROM agent_team_splits WHERE orderId=?").bind(order.id).first();
        assert.equal((await get()).memberCents,null);
        await db.prepare("INSERT INTO order_procurement_cost(orderId,goodsNo,costCents,source,updatedAt) VALUES(?,'test',?,'manual',?)").bind(order.id,cost,Date.now()).run();
        await db.prepare("UPDATE orders SET status='complete',paidAt=?,completedAt=? WHERE id=?").bind(Date.now(),Date.now(),order.id).run();
        return get;
      };
      const fixed=await place("fixed",120,800);
      const percent=await place("percent",5000,800);
      const privatePreview=async (cookie,productKey)=>{
        const response=await call("/api/agent/estimates",undefined,cookie);
        assert.equal(response.status,200);
        assert.deepEqual(response.data.items.find(p=>p.productKey===productKey),{productKey});
      };
      await privatePreview(login.cookie,"museAccount");
      await privatePreview(child.cookie,"museAccount");
      const capped=await place("fixed",500,1400);
      assert.equal((await fixed()).memberCents,240);
      assert.equal((await percent()).memberCents,160);
      assert.equal((await capped()).memberCents,80);
      await call("/api/agent/balance",undefined,login.cookie);
      const ledger=(await db.prepare("SELECT agentId,amountCents FROM agent_ledger WHERE orderId=?").bind((await percent()).orderId).all()).results;
      assert.deepEqual(ledger.map(l=>[l.agentId,l.amountCents]),[[parent,320]]);
      const childOrders=await call("/api/agent/orders",undefined,child.cookie);
      assert.deepEqual(childOrders.data.orders.map(o=>o.commissionCents).sort((a,b)=>a-b),[80,160,240]);
      assert.doesNotMatch(JSON.stringify(childOrders.data),/costCents|memberCents|rateBps/);
      await db.prepare("INSERT INTO commission_controls(orderId,state,updatedAt) VALUES(?,'refunded',?)").bind((await percent()).orderId,Date.now()).run();
      assert.ok((await call("/api/agent/orders",undefined,child.cookie)).data.orders.some(o=>o.commissionState==="refunded"));
      const productKeys=(await call(team,undefined,login.cookie)).data.products.map(p=>p.productKey);
      const all={action:"rule",mode:"percent",value:2500,memberId:member.id,productKeys};
      const ownerRate=(id,rateBps)=>call("/api/admin/agent-rate",{id,productKeys,rateBps},session);
      assert.equal((await ownerRate(member.id,4000)).status,403);
      assert.equal((await ownerRate(parent,null)).status,400);
      await teamContext.test("两级代理按本人规则预估单件到手，不返回成本或上级佣金",async()=>{
        const productKey="gpt:philippinesTopup";
        const products=(await call("/api/admin/agents",undefined,session)).data.products;
        assert.equal(products.find(p=>p.productKey===productKey).provisionalUnitCents,10500);
        assert.equal((await manage({...rule,productKey,mode:"percent",value:2500})).status,200);
        const takeHome=async auth=>{
          const {data}=await call("/api/agent/prices",undefined,auth);
          const item=data.items.find(p=>p.productKey===productKey);
          assert.doesNotMatch(JSON.stringify(item),/costCents|unitCents|profitCents|pool|source/i);
          if(auth===child.cookie) assert.equal(item.rateBps,undefined);
          return item.takeHomeCents;
        };
        for (const rateBps of [4000,8000]) {
          assert.equal((await call("/api/admin/agent-rate",{id:parent,productKey,rateBps},session)).status,200);
          assert.equal(await takeHome(login.cookie),rateBps===4000 ? 920 : 1840);
          assert.equal(await takeHome(child.cookie),rateBps===4000 ? 230 : 460);
          await privatePreview(login.cookie,productKey);
          await privatePreview(child.cookie,productKey);
        }
        const setCost=unitCents=>call("/api/admin/product-supply",{key:"philippinesTopup",action:"cost",unitCents},session);
        try {
          assert.equal((await setCost(0)).status,200);
          assert.equal(await takeHome(child.cookie),2560);
          assert.equal((await setCost(12798)).status,200);
          assert.equal(await takeHome(login.cookie),2);
          assert.equal(await takeHome(child.cookie),1);
          assert.equal((await manage({...rule,productKey,mode:"fixed",value:500})).status,200);
          assert.equal(await takeHome(child.cookie),2);
          assert.equal((await setCost(13000)).status,200);
          assert.equal(await takeHome(child.cookie),0);
          await privatePreview(login.cookie,productKey);
          await privatePreview(child.cookie,productKey);
        } finally {
          await db.prepare("UPDATE product_supply SET unitCents=10500,fixedCost=0 WHERE productKey='philippinesTopup'").run();
        }
      });
      assert.equal((await ownerRate(parent,3500)).status,200);
      const rates=(await call("/api/admin/agents",undefined,session)).data.rates.filter(r=>r.agentId===parent);
      assert.equal(rates.filter(r=>r.rateBps===3500).length,productKeys.length);
      assert.equal((await manage({...all,productKeys:productKeys.slice(1)})).status,409);
      assert.equal((await manage({...all,mode:"fixed"})).status,400);
      assert.equal((await manage({...all,value:10001})).status,400);
      assert.equal((await manage({...all,memberId:parent})).status,403);
      assert.equal((await manage(all)).status,200);
      const splits=(await call(team,undefined,login.cookie)).data.rules;
      assert.equal(splits.filter(r=>r.memberId===member.id && r.mode==="percent" && r.value===2500).length,productKeys.length);
      assert.equal((await manage(rule)).status,200);
      assert.deepEqual((await call("/api/agent/orders",undefined,child.cookie)).data.orders.map(o=>o.commissionCents).sort((a,b)=>a-b),[80,160,240]);
      await teamContext.test("二级只看到本人金额，不返回上游成本明细，退款记录仍可见",async()=>{
        const check=()=>privatePreview(child.cookie,"muse310");
        const preview=async()=>(await call("/api/agent/prices",undefined,child.cookie)).data.items.find(p=>p.productKey==="muse310");
        await db.prepare("DELETE FROM agent_team_rules WHERE memberId=?").bind(member.id).run();
        await check();
        await db.prepare("DELETE FROM agent_product_rates WHERE productKey='muse310' AND agentId=?").bind(parent).run();
        assert.equal((await manage({...rule,productKey:"muse310",mode:"percent",value:2500})).status,200);
        await check();
        assert.equal((await preview()).pendingReason,"upstream");
        const order=(await call("/api/orders",{...checkout,planId:"muse310",referralCode:member.referralCode,requestId:randomUUID()})).data;
        await db.prepare("UPDATE orders SET status='complete',paidAt=?,completedAt=? WHERE id=?").bind(Date.now(),Date.now(),order.id).run();
        await db.prepare("INSERT INTO order_procurement_cost(orderId,goodsNo,costCents,source,updatedAt) VALUES(?,'test',450,'supplier',?)").bind(order.id,Date.now()).run();
        assert.equal((await ownerRate(parent,7500)).status,200);
        await check();
        assert.equal((await call("/api/admin/order-cost",{id:order.id,supplierName:"fixture",costCents:3500},session)).status,200);
        await check();
        const action={orderId:order.id,action:"refund",reason:"已核实退款，仅登记零佣金冲正",requestId:randomUUID()};
        assert.equal((await call("/api/admin/owner-commission-action",action,session)).status,200);
        for (const cookie of [child.cookie,login.cookie]) {
          const record=(await call("/api/agent/orders",undefined,cookie)).data.orders.find(o=>o.code===order.code);
          assert.equal(record.commissionState,"refunded");
          assert.equal(record.ruleVersion,0);
        }
        await check();
      });
      await teamContext.test("仅新建的 Plus 代充单按份记暂定成本，实付优先，重试不改历史单",async()=>{
        const productKey="gpt:philippinesTopup";
        assert.equal((await call("/api/admin/agent-rate",{id:parent,productKey,rateBps:4000},session)).status,200);
        assert.equal((await manage({...rule,productKey,mode:"percent",value:2500})).status,200);
        const input={...checkout,product:"gpt",planId:"philippinesTopup",referralCode:member.referralCode,quantity:2,requestId:randomUUID()};
        const response=await call("/api/orders",input);
        assert.equal(response.status,201);
        const {id,amountCents}=response.data;
        assert.equal(amountCents,25600);
        assert.doesNotMatch(JSON.stringify(response.data),/costCents|provisional/);
        const cost=()=>db.prepare("SELECT costCents,source,commissionCents,memberCents FROM order_procurement_cost JOIN agent_order_commissions USING(orderId) JOIN agent_team_splits USING(orderId) WHERE orderId=?").bind(id).first();
        assert.deepEqual(await cost(),{costCents:21000,source:"provisional",commissionCents:1840,memberCents:460});
        assert.equal((await call("/api/admin/update",{id,action:"confirm"},session)).status,200);
        assert.equal((await call("/api/admin/confirm-external-delivery",{id,checked:true,note:"测试已确认交付完成"},session)).status,200);
        await call("/api/agent/balance",undefined,login.cookie);
        assert.equal((await db.prepare("SELECT amountCents FROM agent_ledger WHERE orderId=?").bind(id).first()).amountCents,1840);
        assert.equal((await call("/api/admin/order-cost",{id,supplierName:"fixture",costCents:20000},session)).status,200);
        assert.equal((await call("/api/orders",input)).status,200);
        assert.deepEqual(await cost(),{costCents:20000,source:"manual",commissionCents:1840,memberCents:460});
        const legacy={...input,requestId:randomUUID()};
        const old=(await call("/api/orders",legacy)).data;
        await db.prepare("DELETE FROM order_procurement_cost WHERE orderId=?").bind(old.id).run();
        assert.equal((await call("/api/orders",legacy)).status,200);
        assert.equal(await db.prepare("SELECT costCents FROM order_procurement_cost WHERE orderId=?").bind(old.id).first(),null);
      });
      await teamContext.test("店主管理二级账号，重置仅使本人旧会话和旧密码失效",async()=>{
        const result=(await call("/api/admin/agents",undefined,session)).data;
        assert.ok(result.members.some(m=>m.id===member.id && m.partnerId===parent && m.hasLogin===1));
        assert.doesNotMatch(JSON.stringify(result),/passwordHash|salt/);
        const path="/api/admin/agent-reset";
        const next=randomUUID(), payload={id:member.id,password:next};
        assert.equal((await call(path,payload,login.cookie)).status,401);
        assert.equal((await call(path,{...payload,password:""},session)).status,400);
        assert.equal((await call(path,payload,session)).status,200);
        assert.equal((await call("/api/agent/me",undefined,child.cookie)).status,401);
        assert.equal((await call("/api/agent/me",undefined,login.cookie)).status,200);
        assert.equal((await call("/api/agent/login",{code:member.referralCode,password:key})).status,401);
        assert.equal((await call("/api/agent/login",{code:member.referralCode,password:next})).status,200);
      });
      const replacement=randomUUID();
      const reset={action:"resetPassword",memberId:member.id,password:replacement};
      assert.equal((await manage({...reset,memberId:parent})).status,403);
      assert.equal((await manage({...reset,password:""})).status,400);
      assert.equal((await manage(reset)).status,200);
      assert.equal((await call("/api/agent/me",undefined,child.cookie)).status,401);
      assert.equal((await call("/api/agent/login",{code:member.referralCode,password:key})).status,401);
      const renewed=await call("/api/agent/login",{code:member.referralCode,password:replacement});
      assert.equal((await call("/api/agent/me",undefined,renewed.cookie)).data.role,"member");
      assert.equal((await manage({action:"status",memberId:member.id,status:"disabled"})).status,200);
      assert.equal((await call("/api/agent/me",undefined,child.cookie)).status,401);
      assert.equal((await call("/api/referral?code="+member.referralCode)).data.valid,false);
      const found=await call("/api/orders/find",{identifier:(await fixed()).orderId});
      assert.equal("support" in found.data,false);
      const remove={action:"remove",memberId:member.id,confirmed:true};
      assert.equal((await manage({...remove,memberId:parent})).status,403);
      assert.equal((await manage({...remove,confirmed:false})).status,400);
      assert.equal((await manage(remove)).status,200);
      assert.deepEqual((await call(team,undefined,login.cookie)).data.members,[]);
      assert.equal((await manage({action:"status",memberId:member.id,status:"active"})).status,403);
      assert.equal((await fixed()).memberCents,240);
      assert.equal((await call("/api/referral?code="+member.referralCode)).data.valid,false);
    });
    assert.equal((await call("/api/admin/agent-status",{id:created.data.id,status:"disabled"},session)).status,200);
    assert.equal((await call(`/api/referral?code=${created.data.referralCode}`)).data.valid,false);
    const disabledOrder=(await call("/api/orders",{...checkout,requestId:randomUUID()})).data;
    assert.equal(await db.prepare("SELECT * FROM agent_order_attribution WHERE orderId=?").bind(disabledOrder.id).first(),null);
    assert.equal((await call("/api/agent/me",undefined,login.cookie)).status,401);
    assert.equal((await call("/api/admin/agent-status",{id:created.data.id,status:"active"},session)).status,200);
    assert.equal((await call("/api/agent/me",undefined,login.cookie)).status,401);
    const audit=await db.prepare("SELECT action,agentId,productKey,amountCents FROM agent_audit WHERE agentId=? OR productKey='museAccount'").bind(created.data.id).all();
    assert.ok(audit.results.some(event=>event.action==="create"));
    assert.ok(audit.results.some(event=>event.action==="rule" && event.amountCents===400));
    assert.doesNotMatch(JSON.stringify(audit.results),/ExamplePassword|passwordHash|salt/);
  });

  await t.test("Muse 两种规格的库存互不混用", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    for (const [id, product] of [["basic-stock", "muse-basic-43844575"], ["warranty-stock", "muse-7day"]]) {
      await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt) VALUES(?,?,?,?,?,?)").bind(id, product, id, id, id, Date.now()).run();
    }
    for (const [planId, expected] of [["warranty", "warranty-stock"], ["basic", "basic-stock"]]) {
      const created = (await createHistorical("/api/orders", { product: "muse", planId, email: `stock-${planId}@example.com`, method: "alipay", acceptedTerms: true, requestId: randomUUID() })).data;
      await call("/api/admin/update", { id: created.id, action: "confirm" }, session);
      const options=planId==="warranty"?{expectedInventory:true,expectedGoodsNo:"owner:museWarranty"}:{};
      assert.equal((await call("/api/admin/supplier-deliver",{id:created.id,...options},session)).status,200);
      const card=await db.prepare("SELECT id FROM inventory_cards WHERE batchOrderId=? OR orderId=?").bind(created.id,created.id).first();
      assert.equal(card.id,expected);
    }
  });

  await t.test("Muse 历史基础款保留原货源", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    for (const [planId, amount, goods] of [["basic", 1400, "G66668406"]]) {
      const input = { product: "muse", planId, email: `${planId}@example.com`, method: "alipay", acceptedTerms: true, requestId: randomUUID() };
      const created = await createHistorical("/api/orders", input);
      assert.equal(created.status, 201); assert.equal(created.data.amountCents, amount);
      assert.equal((await call("/api/orders", { ...input, planId: planId === "basic" ? "warranty" : "basic" })).status, 409);
      await call("/api/admin/update", { id: created.data.id, action: "confirm" }, session);
      assert.equal((await call("/api/admin/supplier-deliver", { id: created.data.id, expectedGoodsNo:goods, expectedCents:412 }, session)).status, 200);
      assert.equal(supplierGoods, goods); assert.equal(supplierRemark, '订单码:' + created.data.code + ' 平台订单:' + created.data.id);
      const email = sentMessages.find(item => item.to === `${planId}@example.com` && item.purpose === "buyer_delivery");
      assert.ok(email); assert.match(email.text, planId === "basic" ? /不含 7 天质保/ : /7 天内封号/);
      if (planId === "basic") {
        assert.match(email.text, /Muse 基础款首次登录[\s\S]*四条横线前的邮箱[\s\S]*四条横线后面的完整网址[\s\S]*回到 Muse 输入验证码/);
        assert.match(email.text, /稳定使用 7 天/);
        assert.doesNotMatch(email.text, /立即.{0,10}换绑|立即.{0,10}更换邮箱/);
      } else assert.doesNotMatch(email.text, /Muse 基础款首次登录/);
    }
  });

  await t.test("新号旧单改走本店卡密，缺货不采购，核款后按数量发货并登记成本",async()=>{
    await db.prepare("DELETE FROM rate_limits").run();
    const before=[supplierPurchases,leadxusOrders.size];
    const make=async()=> (await call("/api/orders",{product:"muse",planId:"warranty",email:randomUUID()+"@"+"example.com",quantity:2,method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    const {id}=await make();
    assert.equal((await db.prepare("SELECT supplierProvider FROM orders WHERE id=?").bind(id).first()).supplierProvider,null);
    await db.prepare("UPDATE orders SET supplierProvider='leadxus' WHERE id=?").bind(id).run();
    const preview=()=>call("/api/admin/supplier-preview",{id},session);
    const deliver=()=>call("/api/admin/supplier-deliver",{id,expectedGoodsNo:"owner:museWarranty",expectedInventory:true},session);
    const stock=n=>db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt,costCents) VALUES(?,'owner:museWarranty',?,?,?,?,?)").bind("new"+n,"sample"+n,"hash"+n,"local",Date.now(),150).run();
    await stock(1);
    assert.equal((await deliver()).status,409);
    await call("/api/admin/update",{id,action:"confirm"},session);
    assert.equal((await preview()).status,409);
    assert.equal((await deliver()).status,409);
    await stock(2);
    assert.equal((await preview()).data.inventory,true);
    assert.equal((await deliver()).status,200);
    assert.equal((await deliver()).status,409);
    assert.equal((await db.prepare("SELECT costCents FROM order_procurement_cost WHERE orderId=?").bind(id).first()).costCents,300);
    const failed=await make();
    await call("/api/admin/update",{id:failed.id,action:"confirm"},session);
    await stock(3);await stock(4);
    deliveryFailure=true;
    const send=()=>call("/api/admin/supplier-deliver",{id:failed.id,expectedGoodsNo:"owner:museWarranty",expectedInventory:true},session);
    try {assert.equal((await send()).status,502);} finally {deliveryFailure=false;}
    assert.equal((await send()).status,409);
    assert.equal((await db.prepare("SELECT state FROM supplier_fulfillment WHERE orderId=?").bind(failed.id).first()).state,"mail_unknown");
    assert.deepEqual([supplierPurchases,leadxusOrders.size],before);
  });

  await t.test("分类排序校验、持久化与私有货源备注隔离", async () => {
    const url = "/api/admin/catalog-preferences";
    const catalog = (await call("/api/admin/catalog",undefined,session)).data;
    const note = "仅店主采购测试";
    for (const section of ["Muse","Muse Token","GPT","Gemini"]) {
      const keys = catalog.products.filter(p=>p.category===section).map(p=>p.key).reverse();
      assert.ok(keys.length);
      const input = {action:"order",section,keys};
      assert.equal((await call(url,input)).status,401);
      assert.equal((await call(url,{...input,keys:[...keys,keys[0]]},session)).status,409);
      assert.equal((await call(url,{...input,keys:["unknown"]},session)).status,409);
      assert.equal((await call(url,input,session)).status,200);
      assert.deepEqual((await call("/api/catalog/custom")).data.displayOrder[section],keys);
    }
    const input = {action:"note",key:"museWarranty",note};
    assert.equal((await call(url,input)).status,401);
    assert.equal((await call(url,{...input,note:"a".repeat(2001)},session)).status,400);
    assert.equal((await call(url,input,session)).status,200);
    const data = (await call("/api/admin/catalog",undefined,session)).data;
    assert.equal(data.products.find(p=>p.key===input.key).sourceNote,note);
    assert.ok(!JSON.stringify((await call("/api/catalog/custom")).data).includes(note));
    assert.equal((await call(url,{...input,note:""},session)).status,200);
  });

  for (const [plan, price, warranty] of [
    ["month", 12800, /剩余天数退差价/],
    ["ultra", 64800, /Ultra 5X/],
  ]) {
    await t.test(`Gemini ${plan} 月卡独立定价，核款后由店主发货`, async () => {
      await db.prepare("DELETE FROM rate_limits").run();
      const sql = readFileSync(`scripts/launch-gemini-${plan}.sql`,"utf8");
      await db.prepare(sql).run();
      const offer = (await call("/api/catalog/custom")).data.items.find(p => p.category === "Gemini");
      assert.equal(offer.priceCents, price);
      const input = {product:"gpt",planId:"custom:"+offer.id,email:"month@example.com",method:"alipay",
        acceptedTerms:true,requestId:randomUUID(),expectedUnitPriceCents:price};
      const before = supplierPurchases;
      assert.equal((await call("/api/orders",{...input,expectedUnitPriceCents:4900})).status,409);
      const order = (await call("/api/orders",input)).data;
      assert.equal(order.amountCents,price);
      assert.equal((await call("/api/orders",input)).data.id,order.id);
      const note = "店主专用采购入口";
      assert.equal((await call("/api/admin/catalog-preferences",{action:"note",key:input.planId,note},session)).status,200);
      assert.equal((await call("/api/admin/delivery-files?orderId="+order.id,undefined,session)).data.sourceNote,note);
      const delivery = {id:order.id,goodsNo:"手工交付",card:"TEST-MONTH"};
      const send = () => call("/api/admin/send-delivery",delivery,session);
      assert.equal((await send()).status,409);
      await call("/api/admin/update",{id:order.id,action:"confirm"},session);
      assert.equal((await send()).status,200);
      assert.equal((await call("/api/orders/lookup",order)).data.status,"complete");
      const mail = sentMessages.findLast(m => m.to === input.email);
      assert.match(mail.text,/TEST-MONTH/);
      assert.match(mail.text,warranty);
      assert.ok(!JSON.stringify(mail).includes(note));
      assert.equal(supplierPurchases,before);
      await db.prepare("DELETE FROM custom_products WHERE id=?").bind(offer.id).run();
    });
  }

  await t.test("Plus 备货按整单竞争，成功结转，未知结果保留，停用不再分配",async()=>{
    await db.prepare("DELETE FROM rate_limits").run();
    const stock=(input)=>call("/api/admin/plus-stock",input,session);
    const buy=async()=> (await call("/api/orders",{product:"gpt",planId:"vietnamPlus30",method:"wechat",requestId:randomUUID(),acceptedTerms:true,email:"stock@example.test"})).data.id;
    const confirm=id=>call("/api/admin/update",{id,action:"confirm"},session);
    const batch={action:"add",batch:randomUUID(),cost:1234,count:1};
    assert.equal((await stock(batch)).data.available,1);
    assert.equal((await stock(batch)).data.available,1);
    assert.equal((await stock({action:"toggle",enabled:true})).data.enabled,1);
    const a=await buy(),b=await buy();
    assert.ok(a&&b);
    assert.equal((await stock({action:"reserve",id:a})).status,409);
    await Promise.all([confirm(a),confirm(b)]);
    const reserved=async id=>(await call("/api/admin/plus-stock?id="+id,undefined,session)).data.items;
    const [first,second]=(await reserved(a)).length?[a,b]:[b,a];
    assert.equal((await reserved(second)).length,0);
    const ids=(await reserved(first)).map(item=>item.id).join(",");
    assert.ok(ids);
    const send=(id,stockIds)=>call("/api/admin/send-delivery",{id,stockIds,extraCost:3456,freeText:true,card:"测试说明"},session);
    assert.equal((await send(first,"")).status,409);
    assert.equal((await send(first,ids)).status,200);
    assert.equal((await send(first,ids)).status,409);
    assert.equal((await db.prepare("SELECT costCents FROM order_procurement_cost WHERE orderId=?").bind(first).first()).costCents,4690);
    const multi=await buy();
    await db.prepare("UPDATE orders SET quantity=2 WHERE id=?").bind(multi).run();
    await stock({...batch,batch:randomUUID()});
    await confirm(multi);
    assert.equal((await reserved(multi)).length,0);
    await stock({...batch,batch:randomUUID()});
    assert.equal((await stock({action:"reserve",id:multi})).data.items.length,2);
    const undo = async id => {
      const {paidAt} = await db.prepare("SELECT paidAt FROM orders WHERE id=?").bind(id).first();
      return call("/api/admin/update",{id,action:"cancel_confirmation",paidAt,checked:true},session);
    };
    assert.equal((await undo(first)).status,409);
    assert.equal((await undo(multi)).status,200);
    assert.equal((await reserved(multi)).length,0);
    const held=(await stock({action:"reserve",id:second})).data.items;
    deliveryFailure=true;
    try {assert.equal((await send(second,String(held[0].id))).status,502);} finally {deliveryFailure=false;}
    assert.equal((await undo(second)).status,409);
    assert.equal((await reserved(second)).length,1);
    assert.equal((await stock({action:"release",id:second})).status,409);
    const external=await buy();await confirm(external);
    assert.equal((await call("/api/admin/confirm-external-delivery",{id:external,checked:true,note:"模拟外部交付确认"},session)).status,200);
    await stock({...batch,batch:randomUUID()});
    await stock({action:"toggle",enabled:false});
    const off=await buy();await confirm(off);
    assert.equal((await reserved(off)).length,0);
    const summary=(await stock()).data;
    assert.deepEqual([summary.used,summary.reserved,summary.available],[2,1,1]);
  });

  await t.test("GPT 手动交付：沟通不完单，教程隔离，发货成功完单，采购与发货互斥", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const create = async () => (await createHistorical("/api/orders", {product:"gpt",planId:"halfPriceAccountOneMonth",email:"manual-gpt@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    const gpt = await create();
    const payload = {id:gpt.id,card:"EXAMPLE-ACCOUNT",goodsNo:"G88655555"};
    const before = supplierPurchases;
    assert.equal((await call("/api/admin/send-delivery",payload)).status,401);
    assert.equal((await call("/api/admin/send-delivery",payload,session)).status,409);
    await call("/api/admin/update",{id:gpt.id,action:"confirm"},session);
    await call("/api/admin/contact-buyer",{id:gpt.id,message:"这是沟通内容"},session);
    assert.equal((await call("/api/orders/lookup",gpt)).data.status,"processing");
    const options=await call(`/api/admin/delivery-files?orderId=${gpt.id}`,undefined,session);
    assert.deepEqual(options.data.sources.map(s=>s.goodsNo),["G95786160","G88655555","G75777360","G63757710"]);
    assert.equal((await call("/api/admin/send-delivery",{...payload,goodsNo:"G37376813"},session)).status,400);
    assert.equal((await call("/api/admin/send-delivery",{...payload,goodsNo:"G75777360"},session)).status,400);
    assert.equal((await call("/api/admin/send-delivery",payload,session)).status,200);
    assert.equal((await call("/api/orders/lookup",gpt)).data.status,"complete");
    const mail=sentMessages.findLast(m=>m.to==="manual-gpt@example.com");
    assert.match(mail.subject,/GPT/);assert.match(mail.text,/请使用电脑登录/);assert.doesNotMatch(mail.text,/Muse 成品账号使用教程/);
    assert.equal((await call("/api/admin/supplier-deliver",{id:gpt.id},session)).status,409);
    assert.equal(supplierPurchases,before);
    const manual = await create();
    const free = {id:manual.id,freeText:true,card:"自填交付内容",instructions:"自填说明"};
    const templateApi = input=>call("/api/admin/manual-template",input,session);
    const draft={title:"模板测试",updatedAt:null,enabled:true,blocks:[{type:"text",content:"售后测试<内容>"},{type:"image",url:"https://musetoken.store/api/tutorial-images/"+randomUUID(),caption:"示例图"}]};
    assert.equal((await templateApi({...draft,title:"buyer@example.test"})).status,400);
    assert.equal((await templateApi({...draft,blocks:[]})).status,400);
    assert.equal((await templateApi({...draft, title:"密码：测试值"})).status,400);
    draft.blocks.push({type:"text",content:"邮箱：\n密码：  \n2FA 密钥：\n收件链接：\n----\n充值卡密：\n售后说明"});
    const first=(await templateApi(draft)).data.template;
    assert.deepEqual((await templateApi()).data.template,first);
    assert.equal((await templateApi(draft)).status,409);
    free.templateVersion=first.updatedAt;
    assert.equal((await call("/api/admin/send-delivery",free,session)).status,409);
    await call("/api/admin/update",{id:manual.id,action:"confirm"},session);
    const paused=(await templateApi({...first,enabled:false})).data.template;
    const sendVersion=version=>call("/api/admin/send-delivery",{...free,templateVersion:version},session);
    assert.equal((await sendVersion(paused.updatedAt)).status,409);
    const revised=(await templateApi({...paused,enabled:true,title:"更新后模板"})).data.template;
    assert.equal((await sendVersion(first.updatedAt)).status,409);
    free.templateVersion=revised.updatedAt;
    assert.equal((await call("/api/admin/send-delivery",free,session)).status,200);
    assert.equal((await call("/api/admin/send-delivery",free,session)).status,409);
    assert.match(sentMessages.at(-1).text,/自填交付内容[\s\S]*自填说明/);
    assert.match(sentMessages.at(-1).text,/更新后模板[\s\S]*示例图/);
    assert.match(sentMessages.at(-1).html,/售后测试&lt;内容&gt;/);
    assert.equal((await templateApi({...revised,action:"delete"})).data.template,null);
    assert.equal((await templateApi()).data.template,null);
    assert.equal(supplierPurchases,before);
    const failed=await create();
    await call("/api/admin/update",{id:failed.id,action:"confirm"},session);
    deliveryFailure=true;
    assert.equal((await call("/api/admin/send-delivery",{...payload,id:failed.id},session)).status,502);
    deliveryFailure=false;
    assert.equal((await call("/api/orders/lookup",failed)).data.status,"processing");
    assert.equal((await call("/api/admin/send-delivery",{...payload,id:failed.id},session)).status,409);
    legacyMessages.push({id:"delivery-mail",direction:"sent",subject:`GPT Plus 代充 · 订单 ${failed.code}`,text:"已发货",date:Date.now(),canReply:false});
    const original=await db.prepare("SELECT text,createdAt FROM delivery_history WHERE orderId=?").bind(failed.id).first();
    const exact={direction:"sent",subject:failed.title+" · 订单 "+failed.code,text:original.text,date:original.createdAt};
    legacyMessages.push({...exact,text:"other"},{...exact,direction:"received"},{...exact,date:original.createdAt-300000});
    assert.equal((await call("/api/admin/reconcile-delivery",{id:failed.id},session)).data.reconciled,false);
    legacyMessages.push(exact);
    const reconciled=await call("/api/admin/reconcile-delivery",{id:failed.id},session);
    assert.equal(reconciled.status,200);
    assert.equal(reconciled.data.reconciled,true);
    legacyMessages.length=0;
    assert.equal((await call("/api/orders/lookup",failed)).data.status,"complete");
    assert.equal((await call("/api/admin/supplier-deliver",{id:failed.id},session)).status,409);
    assert.equal((await call("/api/admin/confirm-external-delivery",{id:failed.id,checked:true,note:"人工核查邮件完成"},session)).status,409);
    assert.equal(supplierPurchases,before);
    const conflict=await create();await call("/api/admin/update",{id:conflict.id,action:"confirm"},session);
    await db.prepare("INSERT INTO supplier_fulfillment(orderId,state,updatedAt) VALUES(?,'purchase_unknown',?)").bind(conflict.id,Date.now()).run();
    assert.equal((await call("/api/admin/send-delivery",{...payload,id:conflict.id},session)).status,409);
  });

  await t.test("同一买家两笔独立付款，纠正错误邮箱后仅重试第二笔，双击不重复发货",async()=>{
    await db.prepare("DELETE FROM rate_limits").run();
    const email="delivery@example.com", typo="delivery@.example.com";
    const create=email=>call("/api/orders",{product:"gpt",planId:"philippinesTopup",email,method:"alipay",acceptedTerms:true,requestId:randomUUID()});
    for(const invalid of [typo,"buyer@example..com","buyer@-example.com"]) assert.equal((await create(invalid)).status,400);
    const first=(await create(email)).data, second=(await create(email)).data;
    for(const order of [first,second]) assert.equal((await call("/api/admin/update",{id:order.id,action:"confirm"},session)).status,200);
    const send=(id,fields={})=>call("/api/admin/send-delivery",{id,freeText:true,card:"fixture-"+id,...fields},session);
    assert.equal((await send(first.id)).status,200);
    await db.prepare("UPDATE orders SET target=? WHERE id=?").bind(typo,second.id).run();
    const attempt=randomUUID();
    await db.prepare("INSERT INTO delivery_history(id,orderId,state,text,createdAt) VALUES(?,?,'unknown','fixture',?)").bind(attempt,second.id,Date.now()).run();
    await db.prepare("INSERT INTO delivery_emails(orderId,status,createdAt) VALUES(?,'unknown',?)").bind(second.id,Date.now()).run();
    const path="/api/admin/prepare-mail-retry", input={id:second.id,attempt,recipient:email,confirmNotSent:true};
    const count=()=>sentMessages.filter(m=>m.to===email && m.purpose==="buyer_delivery").length;
    const before=count();
    assert.equal((await call(path,input)).status,401);
    assert.equal((await call(path,{...input,confirmNotSent:false},session)).status,400);
    assert.equal((await call(path,{...input,id:first.id},session)).status,409);
    assert.equal((await call(path,input,session)).status,200);
    assert.equal((await call(path,input,session)).status,409);
    assert.equal((await send(second.id)).status,409);
    assert.equal(count(),before);
    const retry=()=>send(second.id,{retryAttempt:attempt,recipient:email});
    assert.deepEqual((await Promise.all([retry(),retry()])).map(r=>r.status).sort(),[200,409]);
    assert.equal(count(),before+1);
    for (const order of [first,second]) {
      const row=await db.prepare("SELECT o.status,o.target,d.sendCount FROM orders o JOIN delivery_emails d ON d.orderId=o.id WHERE o.id=?").bind(order.id).first();
      assert.deepEqual([row.status,row.target,row.sendCount],["complete",email,1]);
    }
  });

  await t.test("300 亿 Token 联系客户保留正文，旧邮件限定本单，核款后可确认且不重复发货",async()=>{
    await db.prepare("DELETE FROM rate_limits").run();
    const buyer="test"+"@example.com";
    const created=await call("/api/orders",{...input,planId:"300",quantity:2,email:buyer,requestId:randomUUID()});
    assert.equal(created.status,201);
    const {id,code}=created.data;
    const url="/api/admin/delivery-history?orderId="+id;
    const endpoint="/api/admin/confirm-external-delivery";
    const payload={id,checked:true,note:"客户确认已经收到两份商品"};
    assert.equal((await call(endpoint,payload,session)).status,409);
    await call("/api/admin/update",{id,action:"confirm"},session);
    assert.equal((await call("/api/admin/update",{id,action:"complete"},session)).status,409);
    const now=Date.now()-60000;
    await db.prepare("INSERT INTO audit(orderId,action,createdAt) VALUES(?,'contact_buyer',?)").bind(id,now).run();
    const prior={subject:"Muse 商店订单消息 · "+code,direction:"sent",date:now,text:"旧邮件"};
    legacyMessages.push(prior,{...prior,direction:"received"},{...prior,date:now-600000},{...prior,subject:"其他订单"});
    assert.equal((await call(url)).status,401);
    assert.equal((await call("/api/admin/contact-buyer",{id,message:"两份商品内容"},session)).status,200);
    const records=(await call(url,undefined,session)).data.history;
    assert.deepEqual(records.map(r=>r.state),["contact_sent","contact_archive"]);
    assert.match(records[0].text,/两份商品内容/);
    assert.equal(records[1].text,"旧邮件");
    legacyMessages.length=0;
    const before=[supplierPurchases,sentMessages.length];
    assert.equal((await call(endpoint,payload,session)).status,200);
    assert.equal((await call(endpoint,payload,session)).status,409);
    assert.equal((await call("/api/orders/lookup",created.data)).data.status,"complete");
    assert.deepEqual([supplierPurchases,sentMessages.length],before);
  });
  await t.test("GPT 已在外部交付：核款及确认门槛、并发只完单一次、不采购不发信、启动 T+1", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const create=async ()=>(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email:"external@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    const gpt=await create();
    const agentId=randomUUID();
    await db.prepare("INSERT INTO agents(id,name,referralCode,status,createdAt) VALUES(?,'测试代理',?,'active',?)").bind(agentId,randomUUID(),Date.now()).run();
    await db.prepare("INSERT INTO agent_order_attribution(orderId,agentId,productKey,commissionCents,ruleVersion,createdAt) VALUES(?,?,'gpt:halfPriceAccountOneMonth',200,1,?)").bind(gpt.id,agentId,Date.now()).run();
    const payload={id:gpt.id,checked:true,note:"已在发件箱核对且客户已确认收到"};
    assert.equal((await call("/api/admin/confirm-external-delivery",payload)).status,401);
    assert.equal((await call("/api/admin/confirm-external-delivery",payload,session)).status,409);
    await call("/api/admin/update",{id:gpt.id,action:"confirm"},session);
    assert.equal((await call("/api/admin/confirm-external-delivery",{...payload,checked:false},session)).status,400);
    assert.equal((await call("/api/admin/confirm-external-delivery",{...payload,note:""},session)).status,400);
    const purchases=supplierPurchases,mails=sentMessages.length;
    const results=await Promise.all([call("/api/admin/confirm-external-delivery",payload,session),call("/api/admin/confirm-external-delivery",payload,session)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const order=(await call("/api/orders/lookup",gpt)).data;assert.equal(order.status,"complete");assert.equal(order.delivery.method,"manual");
    assert.equal(supplierPurchases,purchases);assert.equal(sentMessages.length,mails);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM audit WHERE orderId=? AND action='external_delivery_confirmed'").bind(gpt.id).first()).n,1);
    assert.equal((await call("/api/admin/supplier-deliver",{id:gpt.id},session)).status,409);
    assert.equal((await call("/api/admin/send-delivery",{id:gpt.id,card:"EXAMPLE",goodsNo:"G88655555"},session)).status,409);
    const detail=(await call(`/api/admin/agent-orders?agentId=${agentId}`,undefined,session)).data.orders[0];
    assert.equal(detail.settlement,"pending");assert.ok(detail.availableAt>Date.now());
    const blocked=await create();await call("/api/admin/update",{id:blocked.id,action:"confirm"},session);
    await db.prepare("INSERT INTO supplier_fulfillment(orderId,state,updatedAt) VALUES(?,'purchase_unknown',?)").bind(blocked.id,Date.now()).run();
    assert.equal((await call("/api/admin/confirm-external-delivery",{...payload,id:blocked.id},session)).status,409);
  });

  await t.test("采购成本按订单记录并可人工核实", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const order=(await createHistorical("/api/orders",{product:"gpt",planId:"halfPriceAccountOneMonth",email:"cost-test@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    const body={id:order.id,goodsNo:"G88655555",supplierName:"测试货源",costCents:345};
    assert.equal((await call("/api/admin/order-cost",body)).status,401);
    assert.equal((await call("/api/admin/order-cost",body,session)).status,409);
    await call("/api/admin/update",{id:order.id,action:"confirm"},session);
    assert.equal((await call("/api/admin/order-cost",{...body,costCents:-1},session)).status,400);
    assert.equal((await call("/api/admin/order-cost",{id:order.id,costCents:0},session)).status,200);
    assert.equal((await call("/api/admin/order-cost",{id:order.id,costCents:350,goodsNo:"临时 / 1.2"},session)).status,200);
    const saved=await db.prepare("SELECT * FROM order_procurement_cost WHERE orderId=?").bind(order.id).first();
    assert.equal(saved.goodsNo,"临时 / 1.2");
    assert.equal(saved.supplierName,"");
    assert.equal(saved.costCents,350);
    assert.equal((await call("/api/admin/order-cost",body,session)).status,200);
    const orders=(await call(`/api/admin/orders?q=${order.code}`,undefined,session)).data.orders;
    assert.equal(orders[0].costGoodsNo,"G88655555");assert.equal(orders[0].costCents,345);
    assert.equal((await call("/api/admin/order-cost",{...body,goodsNo:"G75777360",costCents:425},session)).status,200);
    const cost=await db.prepare("SELECT * FROM order_procurement_cost WHERE orderId=?").bind(order.id).first();
    assert.equal(cost.goodsNo,"G75777360");assert.equal(cost.costCents,425);
  });

  await t.test("30 亿独立库存，核款后按份自动发送对应兑换地址，失败不重发", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const key = "token:30亿 Token", email = "token30@example.test";
    const stock = data => call("/api/admin/product-stock",{key,...data},session);
    const {template} = (await stock({action:"list"})).data;
    assert.match(template,/6 位大写邀请码/);
    const add = (cards,redeemUrl) => stock({action:"import",cards,redeemUrl,unitCents:100,content:template});
    const order = (quantity=1,mail=email) => call("/api/orders",{product:"muse-token",planId:"30",quantity,
      method:"wechat",email:mail,acceptedTerms:true,requestId:randomUUID(),expectedUnitPriceCents:450});
    const state = async () => (await call("/api/catalog/custom")).data.holds[key];
    const confirm = id => call("/api/admin/update",{id,action:"confirm",confirmAutoCard:true},session);
    const before = [motherPosts,supplierPurchases];
    assert.equal(await state(),"soldOut");
    assert.equal((await order()).status,409);
    assert.equal((await add("DEMO-A","http://example.test/a")).status,400);
    assert.equal((await add("DEMO-A","https://example.test/a")).data.added,1);
    assert.equal((await add("DEMO-B","https://example.test/b")).data.added,1);
    assert.equal((await add("DEMO-B","https://example.test/b")).data.added,0);
    assert.equal(await state(),undefined);
    assert.equal((await order(1,"")).status,400);
    assert.equal((await order(3)).status,409);
    const checkouts = await Promise.all([order(2),order(2)]);
    assert.deepEqual(checkouts.map(r=>r.status).sort(),[201,409]);
    const buyer = checkouts.find(r=>r.status===201).data;
    assert.deepEqual([buyer.email,buyer.inviteCode,buyer.amountCents],[email,undefined,900]);
    assert.equal(await state(),"soldOut");
    const mails = () => sentMessages.filter(m=>m.to===email && m.purpose==="buyer_delivery");
    assert.equal((await call("/api/orders/report",buyer)).data.status,"reported");
    assert.equal((await call("/api/admin/update",{id:buyer.id,action:"confirm"},session)).status,400);
    await db.prepare("UPDATE orders SET expiresAt=0 WHERE id=?").bind(buyer.id).run();
    assert.equal(await state(),"soldOut");
    const held = await db.prepare("SELECT id,tradeNo,product FROM inventory_cards WHERE product=? LIMIT 1").bind("owner:"+key).first();
    assert.equal((await call("/api/admin/inventory-delete",{product:held.product,tradeNo:held.tradeNo,ids:[held.id]},session)).status,409);
    assert.equal(mails().length,0);
    const responses = await Promise.all([confirm(buyer.id),confirm(buyer.id)]);
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
    assert.equal(mails().length,1);
    const delivered = (await call("/api/orders/lookup",buyer)).data;
    assert.equal(delivered.status,"complete");
    for (const code of ["DEMO-A","DEMO-B"]) {
      const link = "https://example.test/"+code.at(-1).toLowerCase();
      assert.ok(delivered.deliveryText.includes(code+"\n"+link));
      assert.ok(mails()[0].html.includes(link));
    }
    assert.equal((await db.prepare("SELECT costCents FROM order_procurement_cost WHERE orderId=?").bind(buyer.id).first()).costCents,200);
    assert.equal((await add("DEMO-C","https://example.test/c")).data.added,1);
    const failed = (await order()).data;
    deliveryFailure=true;
    try {assert.match((await confirm(failed.id)).data.message,/未确认/);} finally {deliveryFailure=false;}
    assert.equal((await confirm(failed.id)).status,409);
    assert.equal((await call("/api/admin/update",{id:failed.id,action:"complete",checked:true},session)).status,409);
    assert.equal((await call("/api/admin/supplier-deliver",{id:failed.id,stockOnly:true},session)).status,409);
    const pending = (await call("/api/orders/lookup",failed)).data;
    assert.deepEqual([pending.status,pending.deliveryText,pending.stockIssue],["processing",undefined,true]);
    assert.equal(await state(),"soldOut");
    assert.deepEqual([motherPosts,supplierPurchases],before);
    await db.prepare("DELETE FROM rate_limits").run();
  });

  await t.test("Muse 300 亿按份采购绝版号同款 30 次 CDK，核价后只发卡，不占用账号", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const make = async email => (await call("/api/orders",{...input,planId:"300",email,requestId:randomUUID()})).data;
    const order=await make("token-guest@example.com"), before=supplierPurchases, posts=motherPosts;
    const preview = id => call("/api/admin/supplier-preview",{id},session);
    const deliver = data => call("/api/admin/supplier-deliver",data,session);
    const paid = id => call("/api/admin/update",{id,action:"confirm"},session);
    assert.equal((await preview(order.id)).status,409);
    assert.equal((await deliver({id:order.id})).status,409);
    assert.equal((await paid(order.id)).status,200);
    leadxusAvailable=false;
    assert.equal((await preview(order.id)).status,409);
    leadxusAvailable=true;
    offeredVariant="wrong-version";
    assert.equal((await preview(order.id)).status,409);
    offeredVariant=motherVariant;
    motherPrice="550001";
    assert.equal((await preview(order.id)).status,409);
    motherPrice="550000";
    const quote=(await preview(order.id)).data;
    const direct=await call("/api/admin/supplier-preview",{id:order.id,directPurchase:true},session);
    assert.equal(direct.data.goodsNo,motherId);
    assert.equal(quote.goodsNo,motherId);
    assert.equal(quote.variantId,motherVariant);
    assert.equal(quote.micros,"550000");
    const payload={id:order.id,expectedGoodsNo:quote.goodsNo,expectedMicros:quote.micros,expectedVariantId:quote.variantId};
    for (const mismatch of [{expectedGoodsNo:"G47298847"},{expectedMicros:"1"},{expectedVariantId:"other"}]) {
      assert.equal((await deliver({...payload,...mismatch})).status,409);
    }
    assert.equal(motherPosts,posts);
    assert.equal((await deliver(payload)).status,200);
    assert.equal(leadxusOrders.get(order.id).product.id,motherId);
    assert.equal(leadxusOrders.get(order.id).quantity,1);
    const mail=sentMessages.findLast(m=>m.to==="token-guest@example.com");
    assert.ok(mail.text.includes("fixture-"+order.id+"-0"));
    assert.match(mail.text,/30 次.*300 亿 Token/);
    assert.match(mail.html,/href="https:\/\/example\.com\/redeem"/);
    assert.doesNotMatch(mail.text,/绝版号|验证码获取地址|登录账号|boost\.ppure|dasaobi|never-show|Leadxus/i);
    assert.equal((await call("/api/orders/lookup",order)).data.delivery.method,"email");
    assert.equal((await deliver(payload)).status,409);
    assert.equal(motherPosts,posts+1);
    const cost=await db.prepare("SELECT goodsNo,costCents FROM order_procurement_cost WHERE orderId=?").bind(order.id).first();
    assert.equal(cost.goodsNo,motherId);
    assert.equal(cost.costCents,369);
    assert.equal(await db.prepare("SELECT 1 FROM muse310_pairs WHERE orderId=?").bind(order.id).first(),null);
    assert.equal(await db.prepare("SELECT 1 FROM inventory_cards WHERE batchOrderId=? OR orderId=?").bind(order.id,order.id).first(),null);

    const retry=await make("token-retry@example.com");
    await db.prepare("UPDATE orders SET supplierProvider=NULL WHERE id=?").bind(retry.id).run();
    await paid(retry.id);
    assert.equal((await preview(retry.id)).data.goodsNo,motherId);
    const initial=leadxusOrders.size;
    leadxusTimeout=true;
    assert.equal((await deliver({...payload,id:retry.id})).status,502);
    leadxusTimeout=false;
    missingLink=true;
    assert.equal((await deliver({id:retry.id})).status,409);
    assert.ok(!sentMessages.some(m=>m.to==="token-retry@example.com" && m.purpose==="buyer_delivery"));
    missingLink=false;
    const posted=motherPosts;
    assert.equal((await deliver({id:retry.id})).status,200);
    assert.equal(motherPosts,posted);
    assert.equal(leadxusOrders.size,initial+1);
    assert.equal(supplierPurchases,before);
  });

  await t.test("已向旧货源采购的 300 亿只查询原单，保留原兑换方式", async () => {
    const before=supplierPurchases, posts=motherPosts;
    for (const goods of ["G55108222","G47298847"]) {
      const email=goods+"@example.com";
      const {id}=(await call("/api/orders",{...input,planId:"300",email,requestId:randomUUID()})).data;
      await call("/api/admin/update",{id,action:"confirm"},session);
      await db.prepare("UPDATE orders SET supplierProvider=NULL WHERE id=?").bind(id).run();
      await db.prepare("INSERT INTO supplier_fulfillment(orderId,state,tradeNo,instruction,updatedAt) VALUES(?,'awaiting',?,?,?)").bind(id,"TEST-LEGACY-"+goods,"source:"+goods,Date.now()).run();
      const retry=()=>call("/api/admin/supplier-deliver",{id},session);
      supplierGoods=goods;
      supplierNoInstructions=true;
      if (goods==="G55108222") {
        assert.equal((await retry()).status,409);
        assert.ok(!sentMessages.some(m=>m.to===email));
        supplierNoInstructions=false;
      }
      assert.equal((await retry()).status,200);
      const mail=sentMessages.findLast(m=>m.to===email);
      assert.match(mail.text,goods==="G55108222"?/muse\.dasaobi\.top/:/boost\.ppure\.cc/);
      assert.doesNotMatch(mail.text,/30 次|example\.com\/fixed/);
    }
    supplierNoInstructions=false;
    assert.equal(motherPosts,posts);
    assert.equal(supplierPurchases,before);
  });

  await t.test("商品货源详情按档位询价且仅管理员可访问", async () => {
    assert.equal((await call("/api/admin/catalog-suppliers",{key:"halfPriceAccountOneMonth"})).status,401);
    const result=await call("/api/admin/catalog-suppliers",{key:"halfPriceAccountOneMonth"},session);
    assert.equal(result.status,200);assert.deepEqual(result.data.items.map(x=>x.goodsNo),["G95786160","G88655555","G75777360","G63757710"]);assert.equal(result.data.items[0].total,3.1);assert.equal(result.data.items[0].balanceEnough,true);
    await db.prepare("INSERT INTO custom_products(id,title,category,description,priceCents,goodsNo,instructions,active,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?)").bind("stock-custom-test","测试货源","测试类目","测试",300,"G12345678","说明",1,Date.now(),Date.now()).run();
    const customCatalog=await call("/api/admin/catalog",undefined,session);assert.equal(customCatalog.data.products.find(x=>x.key==="custom:stock-custom-test").supplier,"G12345678");
    const customQuote=await call("/api/admin/catalog-suppliers",{key:"custom:stock-custom-test"},session);assert.equal(customQuote.status,200);assert.equal(customQuote.data.items[0].goodsNo,"G12345678");
    await db.prepare("DELETE FROM custom_products WHERE id=?").bind("stock-custom-test").run();
    const token=await call("/api/admin/catalog-suppliers",{key:"token:300亿 Token"},session);
    assert.equal(token.status,200);assert.equal(token.data.items[0].goodsNo,motherId);assert.equal(token.data.items[0].variantId,motherVariant);
    assert.equal((await call("/api/admin/catalog-suppliers",{key:"not-valid"},session)).status,400);
    const purchasesBefore = supplierPurchases;
    supplierQuoteErrors.set("G53967132","network");
    try {
      const partial = await call("/api/admin/catalog-suppliers",{key:"philippinesTopup"},session);
      assert.equal(partial.status,200);
      const failed = partial.data.items.find(item => item.goodsNo === "G53967132");
      assert.equal(failed.stock,null);
      assert.match(failed.quoteMessage,/重试/);
      assert.ok(partial.data.items.some(item => item.goodsNo === "G24324524" && item.total > 0));
      assert.equal(supplierPurchases,purchasesBefore);
    } finally {
      supplierQuoteErrors.delete("G53967132");
    }
  });

  await t.test("Mail.com 库存按商品识别且并发分配不重复", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const imported=await call("/api/admin/inventory-import",{tradeNo:"MAIL-STOCK"},session);
    assert.equal(imported.status,200);assert.equal(imported.data.linked,true);assert.equal(imported.data.added,2);
    assert.equal((await call("/api/admin/inventory-import",{tradeNo:"MAIL-STOCK"},session)).data.added,0);
    const make=async email=>{const o=(await call("/api/orders",{product:"gpt",planId:"mailCom",email,method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;assert.equal(o.amountCents,500);await call("/api/admin/update",{id:o.id,action:"confirm"},session);return o;};
    const a=await make("mail-a@example.com"),b=await make("mail-b@example.com");
    const n=supplierPurchases;
    const delivered=await Promise.all([call("/api/admin/supplier-deliver",{id:a.id,expectedInventory:true},session),call("/api/admin/supplier-deliver",{id:b.id,expectedInventory:true},session)]);
    assert.deepEqual(delivered.map(x=>x.status),[200,200]);
    const rows=(await db.prepare("SELECT card,orderId,product FROM inventory_cards WHERE tradeNo='MAIL-STOCK'").all()).results;
    assert.equal(new Set(rows.map(r=>r.orderId)).size,2);assert.ok(rows.every(r=>r.product==="gpt:G24433963"));assert.equal(supplierPurchases,n);
    const mailA=sentMessages.findLast(x=>x.to==="mail-a@example.com"),mailB=sentMessages.findLast(x=>x.to==="mail-b@example.com");assert.ok(mailA && mailB);assert.notEqual(mailA.text,mailB.text);assert.match(mailA.text,/Mail.com/);
    const c=await make("mail-c@example.com");assert.equal((await call("/api/admin/supplier-deliver",{id:c.id},session)).status,409);assert.equal(supplierPurchases,n);
  });

  await t.test("GPT 白号独立价格、货源和教程", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const order=await seedHistoricalGptOrder({product:"gpt",planId:"freeAccount",email:"free-account@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()}, "GPT · 白号（可换绑）", 500);
    assert.equal(order.amountCents,500);
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id},session)).status,409);
    await call("/api/admin/update",{id:order.id,action:"confirm"},session);
    const quote=(await call("/api/admin/supplier-preview",{id:order.id},session)).data;
    assert.equal(quote.goodsNo,"G42078548");assert.equal(quote.total,0.05);
    const before=supplierPurchases;
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id,expectedGoodsNo:quote.goodsNo,expectedCents:5},session)).status,200);
    assert.equal(supplierPurchases,before+1);assert.equal(supplierGoods,"G42078548");
    const mail=sentMessages.findLast(x=>x.to==="free-account@example.com");assert.match(mail.text,/不含 Plus 和半价资格/);assert.match(mail.text,/1 小时/);assert.doesNotMatch(mail.text,/升级 Plus/);
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id},session)).status,409);assert.equal(supplierPurchases,before+1);
  });

  await t.test("正价代充按实际货源选择教程并阻止重复采购", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const make=async email=>{const r=await call("/api/orders",{product:"gpt",planId:"philippinesTopup",email,method:"alipay",acceptedTerms:true,requestId:randomUUID()});assert.equal(r.status,201);await call("/api/admin/update",{id:r.data.id,action:"confirm"},session);return r.data;};
    const stockKey="owner:philippinesTopup";
    for (const unit of [null,9700]) {
      const card=randomUUID();
      const local=await make(`topup-${card}@example.com`);
      await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt,costCents) VALUES(?,?,?,?,?,?,?)").bind(card,stockKey,card,card,"mock",Date.now(),unit).run();
      const payload={id:local.id,expectedGoodsNo:stockKey,expectedInventory:true};
      assert.equal((await call("/api/admin/supplier-deliver",payload,session)).status,200);
      assert.deepEqual(await db.prepare("SELECT costCents,source FROM order_procurement_cost WHERE orderId=?").bind(local.id).first(),
        unit==null ? {costCents:10500,source:"provisional"} : {costCents:unit,source:"inventory"});
    }
    const order=await make("topup-primary@example.com");supplierStock=1;emptyGoods=new Set();
    const preview=(await call("/api/admin/supplier-preview",{id:order.id},session)).data;assert.equal(preview.goodsNo,"G53967132");
    const before=supplierPurchases;assert.equal((await call("/api/admin/supplier-deliver",{id:order.id,expectedGoodsNo:preview.goodsNo,expectedCents:11000},session)).status,200);
    assert.deepEqual(await db.prepare("SELECT costCents,source FROM order_procurement_cost WHERE orderId=?").bind(order.id).first(),{costCents:310,source:"supplier"});
    assert.equal(supplierGoods,"G53967132");const mail=sentMessages.findLast(x=>x.to==="topup-primary@example.com");assert.match(mail.text,/Free 状态/);assert.match(mail.text,/旧货源教程/);assert.doesNotMatch(mail.text,/新货源教程/);assert.match(mail.text,/example.com\/redeem/);assert.doesNotMatch(mail.text,/shuwang\.space/);
    assert.equal((await call("/api/admin/supplier-deliver",{id:order.id},session)).status,409);assert.equal(supplierPurchases,before+1);
    const fallback=await make("topup-fallback@example.com");emptyGoods.add("G53967132");const q=(await call("/api/admin/supplier-preview",{id:fallback.id},session)).data;assert.equal(q.goodsNo,"G24324524");assert.equal((await call("/api/admin/supplier-deliver",{id:fallback.id,expectedGoodsNo:q.goodsNo,expectedCents:11000},session)).status,200);assert.equal(supplierGoods,"G24324524");assert.match(sentMessages.findLast(x=>x.to==="topup-fallback@example.com").text,/新货源教程/);
    const blocked=await make("topup-missing@example.com");emptyGoods.clear();supplierNoInstructions=true;const prior=supplierPurchases;const r=await call("/api/admin/supplier-deliver",{id:blocked.id,expectedGoodsNo:"G53967132",expectedCents:11000},session);assert.equal(r.status,409);assert.equal(supplierPurchases,prior+1);assert.ok(!sentMessages.some(x=>x.to==="topup-missing@example.com" && !x.id?.startsWith("bonus:")));assert.equal((await call("/api/admin/supplier-deliver",{id:blocked.id},session)).status,409);assert.equal(supplierPurchases,prior+1);supplierNoInstructions=false;supplierStock=10;
    const removed=await make("topup-removed@example.com");emptyGoods.clear();supplierStock=1;
    supplierQuoteErrors.set("G53967132",{code:0,msg:"货源商品不存在或已下架"});
    const available=await call("/api/availability");assert.equal(available.data.stock.philippinesTopup,true);
    const removedQuote=await call("/api/admin/supplier-preview",{id:removed.id},session);assert.equal(removedQuote.status,200);assert.equal(removedQuote.data.goodsNo,"G24324524");
    const count=supplierPurchases;assert.equal((await call("/api/admin/supplier-deliver",{id:removed.id,expectedGoodsNo:"G24324524",expectedCents:11000},session)).status,200);assert.equal(supplierPurchases,count+1);
    assert.equal((await call("/api/admin/supplier-deliver",{id:removed.id},session)).status,409);assert.equal(supplierPurchases,count+1);
    supplierQuoteErrors.clear();supplierStock=10;
  });

  await t.test("Gmail 邮箱独立价格、货源、库存与教程", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const make=async email=>{const r=await createHistorical("/api/orders",{product:"gpt",planId:"gmailAccount",email,method:"alipay",acceptedTerms:true,requestId:randomUUID()});assert.equal(r.status,201);assert.equal(r.data.amountCents,1580);return r.data;};
    supplierStock=10;emptyGoods.add("G88230690");
    const legacyInput = {product:"gpt",planId:"gmailAccount",email:"gmail-customer@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()};
    const first = (await createHistorical("/api/orders", legacyInput)).data;
    const retry = await call("/api/orders", legacyInput);
    assert.equal(retry.status, 200);
    assert.equal(retry.data.id, first.id);
    assert.equal(retry.data.title, "Gmail · 谷歌邮箱成品号");
    assert.equal((await call("/api/admin/supplier-deliver",{id:first.id},session)).status,409);
    await call("/api/admin/update",{id:first.id,action:"confirm"},session);
    const quote=(await call("/api/admin/supplier-preview",{id:first.id},session)).data;assert.equal(quote.goodsNo,"G30430004");assert.equal(quote.total,4.85);
    const before=supplierPurchases;assert.equal((await call("/api/admin/supplier-deliver",{id:first.id,expectedGoodsNo:quote.goodsNo,expectedCents:485},session)).status,200);assert.equal(supplierGoods,"G30430004");assert.equal(supplierPurchases,before+1);
    const msg=sentMessages.findLast(x=>x.to==="gmail-customer@example.com");assert.match(msg.text,/仅保障 Gmail 邮箱收件正常/);assert.match(msg.text,/30 分钟/);assert.doesNotMatch(msg.text,/Mail.com 邮箱账号/);
    assert.equal((await call("/api/admin/supplier-deliver",{id:first.id},session)).status,409);assert.equal(supplierPurchases,before+1);
    emptyGoods.delete("G88230690");
    const imported=await call("/api/admin/inventory-import",{tradeNo:"GMAIL-STOCK"},session);assert.equal(imported.data.goodsNo,"G30430004");assert.equal(imported.data.linked,true);assert.equal(imported.data.added,1);assert.equal((await call("/api/admin/inventory-import",{tradeNo:"GMAIL-STOCK"},session)).data.added,0);
    const second=await make("gmail-stock@example.com");await call("/api/admin/update",{id:second.id,action:"confirm"},session);assert.equal((await call("/api/admin/supplier-preview",{id:second.id},session)).data.goodsNo,"G30430004");assert.equal((await call("/api/admin/supplier-deliver",{id:second.id,expectedInventory:true},session)).status,200);assert.equal(supplierPurchases,before+1);
    const inventory=await db.prepare("SELECT product,orderId FROM inventory_cards WHERE card=?").bind("gmail-test-stock").first();assert.equal(inventory.product,"gpt:G30430004");assert.equal(inventory.orderId,second.id);
  });

  await t.test("Gmail 备选库存优先发放并避免重复", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const imported=await call("/api/admin/inventory-import",{tradeNo:"GMAIL-BACKUP"},session);
    assert.equal(imported.data.linked,true);assert.equal(imported.data.added,3);
    assert.equal((await call("/api/admin/inventory-import",{tradeNo:"GMAIL-BACKUP"},session)).data.added,0);
    const make=async email=>{const r=await createHistorical("/api/orders",{product:"gpt",planId:"gmailAccount",email,method:"alipay",acceptedTerms:true,requestId:randomUUID()});await call("/api/admin/update",{id:r.data.id,action:"confirm"},session);return r.data;};
    const primary=await make("gmail-primary-check@example.com");supplierStock=10;
    assert.equal((await call("/api/admin/supplier-preview",{id:primary.id},session)).data.goodsNo,"G88230690");
    emptyGoods.add("G30430004");
    const a=await make("gmail-backup-a@example.com"), b=await make("gmail-backup-b@example.com");
    assert.equal((await call("/api/admin/supplier-preview",{id:a.id},session)).data.goodsNo,"G88230690");
    const before=supplierPurchases;
    const responses=await Promise.all([call("/api/admin/supplier-deliver",{id:a.id,expectedInventory:true},session),call("/api/admin/supplier-deliver",{id:b.id,expectedInventory:true},session)]);
    assert.ok(responses.every(r=>r.status===200));assert.equal(supplierPurchases,before);
    const rows=await db.prepare("SELECT card,orderId FROM inventory_cards WHERE product='gpt:G88230690' AND orderId IS NOT NULL").all();
    assert.equal(rows.results.length,2);assert.equal(new Set(rows.results.map(x=>x.card)).size,2);
    assert.match(sentMessages.findLast(x=>x.to==="gmail-backup-a@example.com").text,/采购后 5 分钟/);
    emptyGoods.clear();supplierStock=10;
  });

  await t.test("批量报价按精确平均单件成本比较", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const order=(await createHistorical("/api/orders",{product:"gpt",planId:"gmailAccount",email:"bulk-price@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    await call("/api/admin/update",{id:order.id,action:"confirm"},session);supplierStock=10;emptyGoods.clear();
    supplierQuotePrices=new Map([["G30430004",4.21],["G88230690",12.61]]);
    const result=await call("/api/admin/supplier-preview",{id:order.id,directPurchase:true},session);
    assert.equal(result.status,200);assert.equal(result.data.goodsNo,"G88230690");assert.equal(result.data.quantity,3);
    supplierQuotePrices.clear();
  });

  await t.test("Gmail 备选自动批购三件，成本分摊且并发不重复", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    await db.prepare("DELETE FROM inventory_cards WHERE product='gpt:G88230690' AND orderId IS NULL").run();
    const make=async email=>{const r=await createHistorical("/api/orders",{product:"gpt",planId:"gmailAccount",email,method:"alipay",acceptedTerms:true,requestId:randomUUID()});await call("/api/admin/update",{id:r.data.id,action:"confirm"},session);return r.data;};
    emptyGoods.add("G30430004");supplierStock=10;
    const a=await make("batch-first@example.com"), b=await make("batch-concurrent@example.com");
    const quote=await call("/api/admin/supplier-preview",{id:a.id},session);assert.equal(quote.data.goodsNo,"G88230690");assert.equal(quote.data.quantity,3);assert.equal(quote.data.total,12.61);
    const before=supplierPurchases;
    // A previous batch finishes after the initial inventory check, during the final quote.
    gmailQuoteHook = async () => {
      gmailQuoteHook = undefined;
      await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt) VALUES('late-stock','gpt:G88230690','late-stock','late-stock','late-stock',?)").bind(Date.now()).run();
    };
    const stale=await call("/api/admin/supplier-deliver",{id:a.id,expectedGoodsNo:"G88230690",expectedCents:1261},session);
    assert.equal(stale.status,409);
    assert.match(stale.data.message,/库存/);
    assert.equal(await db.prepare("SELECT 1 FROM purchase_reservations WHERE orderId=?").bind(a.id).first(),null);
    assert.equal(supplierPurchases,before);
    await db.prepare("DELETE FROM inventory_cards WHERE id='late-stock'").run();
    const results=await Promise.all([a,b].map(o=>call("/api/admin/supplier-deliver",{id:o.id,expectedGoodsNo:"G88230690",expectedCents:1261},session)));
    assert.equal(supplierPurchases,before+1);assert.equal(supplierQuantity,3);assert.equal(results.filter(x=>x.status===200).length,1);
    const cards=await db.prepare("SELECT card,costCents,orderId FROM inventory_cards WHERE tradeNo='BATCH-16688'").all();assert.equal(cards.results.length,3);assert.equal(cards.results.reduce((n,x)=>n+x.costCents,0),1261);assert.equal(cards.results.filter(x=>x.orderId).length,1);
    const pending=results[0].status===200?b:a;
    assert.equal(await db.prepare("SELECT 1 FROM purchase_reservations WHERE orderId=?").bind(pending.id).first(),null);
    const preview=await call("/api/admin/supplier-preview",{id:pending.id},session);assert.equal(preview.data.inventory,true);
    assert.equal((await call("/api/admin/supplier-deliver",{id:pending.id,expectedInventory:true},session)).status,200);
    const costs=await db.prepare("SELECT costCents FROM order_procurement_cost WHERE orderId IN (?,?)").bind(a.id,b.id).all();assert.equal(costs.results.length,2);assert.ok(costs.results.every(x=>x.costCents>=420 && x.costCents<=421));

    const manual=await make("manual-batch@example.com");
    assert.equal((await call("/api/admin/order-cost",{id:manual.id,supplierName:"fixture",costCents:333},session)).status,200);
    gmailTrade="MANUAL-BATCH";
    try {
      assert.equal((await call("/api/admin/supplier-deliver",{id:manual.id,directPurchase:true,expectedGoodsNo:"G88230690",expectedCents:1261},session)).status,200);
    } finally { gmailTrade="BATCH-16688"; }
    assert.deepEqual(await db.prepare("SELECT source,costCents FROM order_procurement_cost WHERE orderId=?").bind(manual.id).first(),{source:"manual",costCents:333});
    assert.equal(supplierPurchases,before+2);emptyGoods.clear();supplierStock=10;
  });

  await t.test("Gmail 批购结果不明时阻止重复采购", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    await db.prepare("DELETE FROM inventory_cards WHERE product='gpt:G88230690' AND orderId IS NULL").run();
    emptyGoods.add("G30430004");supplierStock=10;supplierTimeout=true;
    const make=async email=>{const r=await createHistorical("/api/orders",{product:"gpt",planId:"gmailAccount",email,method:"alipay",acceptedTerms:true,requestId:randomUUID()});await call("/api/admin/update",{id:r.data.id,action:"confirm"},session);return r.data;};
    const a=await make("batch-timeout-a@example.com"),b=await make("batch-timeout-b@example.com"),before=supplierPurchases;
    assert.equal((await call("/api/admin/supplier-deliver",{id:a.id,expectedGoodsNo:"G88230690",expectedCents:1261},session)).status,502);
    assert.equal((await call("/api/admin/supplier-deliver",{id:a.id},session)).status,409);
    assert.equal((await call("/api/admin/supplier-deliver",{id:b.id,expectedGoodsNo:"G88230690",expectedCents:1261},session)).status,409);
    assert.equal(supplierPurchases,before+1);supplierTimeout=false;emptyGoods.clear();supplierStock=10;
  });

  await t.test("库存明细仅管理员查看，逐份列出未分配商品且不暴露卡密", async () => {
    assert.equal((await call("/api/admin/inventory-details")).status,401);
    await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt) VALUES(?,?,?,?,?,?)").bind(randomUUID(),"gpt:G24433963","inventory-private-test",randomUUID(),"TEST-DETAIL",Date.now()).run();
    const r=await call("/api/admin/inventory-details",undefined,session);assert.equal(r.status,200);
    const cards=await db.prepare("SELECT COUNT(*) AS count FROM inventory_cards WHERE orderId IS NULL AND batchOrderId IS NULL").first();assert.equal(r.data.items.length,cards.count);
    assert.ok(r.data.items.some(item=>item.goodsNo==="G24433963" && item.title.includes("Mail.com")));
    assert.ok(r.data.items.every(item=>!("card" in item) && !("cardHash" in item)));
    assert.ok(!JSON.stringify(r.data).includes("inventory-private-test"));
    const path = "/api/admin/inventory-cards";
    const batch = { product: "gpt:G24433963", tradeNo: "TEST-DETAIL" };
    assert.equal((await call(path,batch)).status,401);
    assert.equal((await call(path,{},session)).status,400);
    const orderId = (await db.prepare("SELECT id FROM orders WHERE NOT EXISTS (SELECT 1 FROM inventory_cards WHERE orderId=orders.id) LIMIT 1").first()).id;
    for (const [product,tradeNo,assigned,reserved] of [
      ["muse310",batch.tradeNo,null,null], [batch.product,"OTHER",null,null],
      [batch.product,batch.tradeNo,orderId,null], [batch.product,batch.tradeNo,null,orderId],
    ]) {
      await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt,orderId,batchOrderId) VALUES(?,?,?,?,?,?,?,?)")
        .bind(randomUUID(),product,"excluded",randomUUID(),tradeNo,Date.now(),assigned,reserved).run();
    }
    const view = (await call("/api/admin/catalog",undefined,session)).data;
    const mail = view.products.find(item => item.key === "mailCom");
    const muse = view.products.find(item => item.key === "muse310");
    assert.equal(mail.batches.find(b => b.tradeNo === batch.tradeNo).available,1);
    assert.ok(mail.batches.some(b => b.tradeNo === "OTHER"));
    assert.equal(mail.inventory.available,mail.batches.reduce((n,b)=>n+b.available,0));
    assert.equal(muse.batches.find(b => b.tradeNo === batch.tradeNo).product,"muse310");
    assert.ok(!JSON.stringify(view).includes("inventory-private-test"));
    const result = await call(path,batch,session);
    assert.equal(result.status,200);
    assert.deepEqual(result.data.items.map(item=>item.card),["inventory-private-test"]);
    assert.deepEqual(Object.keys(result.data.items[0]).sort(),["card","id"]);
    await db.prepare("DELETE FROM inventory_cards WHERE card='excluded'").run();
  });

  await t.test("自主商品上下架、价格及发货教程按订单保存",async()=>{
    const draft={title:"测试商品",category:"测试系列",description:"测试介绍",priceCents:1234,goodsNo:"G12345678",instructions:"原教程",active:true};
    assert.equal((await call("/api/admin/custom-products",draft)).status,401);
    const saved=await call("/api/admin/custom-products",draft,session);assert.equal(saved.status,200);const id=saved.data.id;
    const catalog=async()=> (await call("/api/admin/catalog",undefined,session)).data;
    const active=await catalog();
    const listed=active.products.filter(p=>p.key==="custom:"+id);
    assert.equal(listed.length,1);
    assert.equal(listed[0].category,draft.category);
    assert.deepEqual(listed[0].editable,{...draft,id});
    assert.ok(!active.inactive.some(p=>p.id===id));
    const listing=await call("/api/catalog/custom");assert.equal(listing.data.items.find(x=>x.id===id).priceCents,1234);assert.ok(!JSON.stringify(listing.data).includes("原教程"));
    const payload={product:"gpt",planId:`custom:${id}`,email:"custom-test@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()};const order=await call("/api/orders",payload);assert.equal(order.status,201);assert.equal(order.data.amountCents,1234);
    await call("/api/admin/custom-products",{...draft,id,priceCents:2000,instructions:"新教程",active:false},session);
    const offline=await catalog();
    assert.ok(!offline.products.some(p=>p.key==="custom:"+id));
    assert.equal(offline.inactive.find(p=>p.id===id).priceCents,2000);
    assert.ok(!(await call("/api/catalog/custom")).data.items.some(p=>p.id===id));
    assert.equal((await call("/api/orders",payload)).data.id,order.data.id);assert.equal((await call("/api/orders",{...payload,requestId:randomUUID()})).status,400);
    await call("/api/admin/update",{id:order.data.id,action:"confirm"},session);
    const before=supplierPurchases;assert.equal((await call("/api/admin/send-delivery",{id:order.data.id,card:"CUSTOM-CARD",goodsNo:"G12345678"},session)).status,200);assert.equal(supplierPurchases,before);
    const mail=sentMessages.findLast(x=>x.to==="custom-test@example.com");assert.match(mail.text,/原教程/);assert.doesNotMatch(mail.text,/新教程/);
  });

  await t.test("店主取消未付款订单，付款反馈和收款不可误取消",async()=>{
    await db.prepare("DELETE FROM rate_limits").run();const make=async()=> (await call("/api/orders",{product:"muse",email:"cancel-test@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()})).data;
    const a=await make();assert.equal((await call("/api/admin/update",{id:a.id,action:"cancel"})).status,401);assert.equal((await call("/api/admin/update",{id:a.id,action:"cancel"},session)).status,200);
    assert.equal((await db.prepare("SELECT status FROM orders WHERE id=?").bind(a.id).first()).status,"cancelled");
    assert.equal((await call("/api/orders/report",{id:a.id,token:a.token,remarkConfirmed:true})).data.status,"reported");assert.equal((await call("/api/admin/update",{id:a.id,action:"cancel"},session)).status,200);
    assert.equal((await call("/api/orders/report",{id:a.id,token:a.token,remarkConfirmed:true})).data.status,"reported");
    await call("/api/admin/update",{id:a.id,action:"confirm"},session);assert.equal((await call("/api/admin/update",{id:a.id,action:"cancel"},session)).status,409);
  });

  await t.test("店主撤销误核款仅限同一次人工确认且未采购、未发货的订单", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const {id} = (await call("/api/orders",{...input,requestId:randomUUID()})).data;
    const update = data => call("/api/admin/update",{id,...data},session);
    const list = async () => (await call("/api/admin/orders?q="+id,undefined,session)).data;
    const before = await list();
    assert.equal((await update({action:"confirm",reference:"TEST-MANUAL-CANCEL"})).status,200);
    const confirmed = await list();
    const {paidAt,canCancelConfirmation,amountCents} = confirmed.orders[0];
    assert.equal(canCancelConfirmation,1);
    assert.equal(confirmed.summary.revenueCents,before.summary.revenueCents+amountCents);
    const undo = {action:"cancel_confirmation",checked:true,paidAt};
    assert.equal((await update({...undo,checked:false})).status,400);
    assert.equal((await update({...undo,paidAt:paidAt-1})).status,409);
    await db.prepare("INSERT INTO supplier_fulfillment(orderId,state,updatedAt) VALUES(?,'purchase_unknown',?)").bind(id,paidAt).run();
    assert.equal((await list()).orders[0].canCancelConfirmation,0);
    assert.equal((await update(undo)).status,409);
    await db.prepare("DELETE FROM supplier_fulfillment WHERE orderId=?").bind(id).run();
    await db.prepare(`INSERT INTO order_vibe_pay(orderId,outProductId,externalBuyerId,decision,lastCheckedAt,confirmedAt,createdAt,updatedAt)
      VALUES(?,'test','test','ALLOW',1,1,1,1)`).bind(id).run();
    assert.equal((await update(undo)).status,409);
    await db.prepare("DELETE FROM order_vibe_pay WHERE orderId=?").bind(id).run();
    assert.equal((await update(undo)).status,200);
    assert.equal((await update(undo)).status,409);
    assert.equal((await update({action:"complete",checked:true})).status,409);
    const after = await list();
    const row = after.orders[0];
    assert.deepEqual([row.status,row.paidAt,row.reference,row.canCancelConfirmation],["cancelled",null,null,0]);
    assert.equal(after.summary.revenueCents,before.summary.revenueCents);
    assert.equal(after.summary.processing,before.summary.processing);
    const audit = await db.prepare("SELECT action FROM audit WHERE orderId=? AND action IN ('confirm','cancel_confirmation') ORDER BY id").bind(id).all();
    assert.deepEqual(audit.results.map(item=>item.action),["confirm","cancel_confirmation"]);
  });

  await t.test("商品销量只增加后续已核实收款的对应订单",async()=>{
    await db.prepare("DELETE FROM rate_limits").run();
    const {counts:before,orderTotal}= (await call("/api/catalog/sales")).data;
    assert.ok(orderTotal>=SALES_BASE_TOTAL);
    const input={product:"muse-token",planId:"300",email:"token@example.com",inviteCode:"TEST-INVITE",method:"wechat",acceptedTerms:true,requestId:randomUUID()};
    const o=(await call("/api/orders",input)).data;
    assert.equal((await call("/api/catalog/sales")).data.orderTotal,orderTotal);
    assert.equal((await call("/api/orders",input)).data.id,o.id);
    assert.equal((await call("/api/catalog/sales")).data.orderTotal,orderTotal);
    await call("/api/orders/report",{id:o.id,token:o.token,remarkConfirmed:true});
    assert.equal((await call("/api/catalog/sales")).data.orderTotal,orderTotal);
    let values=(await call("/api/catalog/sales")).data.counts;assert.equal(values["token:300"] || 0,before["token:300"] || 0);
    await call("/api/admin/update",{id:o.id,action:"confirm"},session);
    const response=await call("/api/catalog/sales");values=response.data.counts;assert.equal(values["token:300"],(before["token:300"] || 0)+1);
    assert.equal(response.data.orderTotal,orderTotal+1);
    await call("/api/admin/update",{id:o.id,action:"complete"},session);
    assert.equal((await call("/api/catalog/sales")).data.orderTotal,orderTotal+1);
    assert.equal(values["token:200"] || 0,before["token:200"] || 0);assert.doesNotMatch(JSON.stringify(response.data),/TEST-INVITE|example.com/);
  });

  await t.test("每日自动随机增长 10~100 且全天单调递增",()=>{
    assert.equal(salesAutoGrowth(SALES_BASE_AT - 1000),0);
    assert.equal(salesAutoGrowth(SALES_BASE_AT),0);
    const seen = new Set();
    const day0End = Date.parse("2026-12-24T16:00:00Z"); // 2026-12-25 00:00:00 UTC+8
    let prev = 0;
    for (let ts = SALES_BASE_AT; ts <= day0End; ts += 300_000) {
      const cur = salesAutoGrowth(ts);
      assert.ok(cur >= prev);
      prev = cur;
    }
    const day0Growth = salesAutoGrowth(day0End);
    assert.equal(day0Growth, dailyRandomGrowth(0));
    assert.ok(day0Growth >= 10 && day0Growth <= 100);
    seen.add(day0Growth);
    let cumulative = day0Growth;
    for (let d = 1; d < 60; d++) {
      const start = day0End + (d - 1) * 86_400_000;
      const mid = start + 12 * 3_600_000;
      const end = start + 86_400_000;
      const atStart = salesAutoGrowth(start);
      const atMid = salesAutoGrowth(mid);
      const atEnd = salesAutoGrowth(end);
      assert.equal(atStart, cumulative);
      assert.ok(atMid >= atStart && atMid <= atEnd);
      const delta = atEnd - atStart;
      assert.equal(delta, dailyRandomGrowth(d));
      assert.ok(delta >= 10 && delta <= 100);
      seen.add(delta);
      cumulative = atEnd;
    }
    assert.ok(seen.size >= 25);
  });

  await t.test("桌面工作台仅放行 http/https 外链并锁定后台导航域",()=>{
    assert.equal(workbenchUrls.safeExternalUrl("https://zhanghao66.com/item/442"),"https://zhanghao66.com/item/442");
    assert.equal(workbenchUrls.safeExternalUrl("http://example.com/path?a=1#x"),"http://example.com/path?a=1#x");
    assert.equal(workbenchUrls.safeExternalUrl("https://musetoken.store/"),"https://musetoken.store/");
    assert.equal(workbenchUrls.safeExternalUrl("javascript:alert(1)"),null);
    assert.equal(workbenchUrls.safeExternalUrl("file:///C:/Windows/win.ini"),null);
    assert.equal(workbenchUrls.safeExternalUrl("data:text/html,hi"),null);
    assert.equal(workbenchUrls.safeExternalUrl("not a url"),null);
    assert.equal(workbenchUrls.isAdminUrl("https://musetoken.store/admin/"),true);
    assert.equal(workbenchUrls.isAdminUrl("https://musetoken.store/admin/agents/"),true);
    assert.equal(workbenchUrls.isAdminUrl("https://zhanghao66.com/item/442"),false);
  });

  await t.test("销量进页滚动采用 3 秒二次方入出缓动与逐位进位",()=>{
    assert.equal(SALES_ROLL_DURATION_MS,3000);
    assert.equal(easeInOutQuad(0),0);
    assert.equal(easeInOutQuad(0.25),0.125);
    assert.equal(easeInOutQuad(0.5),0.5);
    assert.equal(easeInOutQuad(0.75),0.875);
    assert.equal(easeInOutQuad(1),1);
    assert.equal(interpolateSales(1,523,0),1);
    assert.equal(interpolateSales(1,523,0.5),262);
    assert.equal(interpolateSales(1,523,1),523);

    const start = buildRollSlots(1);
    assert.deepEqual(start,[{kind:"digit",place:0,current:"1",next:"2",carry:0}]);

    const carryTen = buildRollSlots(9.5);
    assert.equal(carryTen.length,2);
    assert.deepEqual(carryTen[0],{kind:"digit",place:1,current:"",next:"1",carry:0.5});
    assert.deepEqual(carryTen[1],{kind:"digit",place:0,current:"9",next:"0",carry:0.5});

    const settled = buildRollSlots(523);
    assert.deepEqual(settled.map(s=>s.kind==="digit" ? s.current : ","),["5","2","3"]);
    assert.ok(settled.every(s=>s.kind==="digit" && s.carry===0));

    const thousand = buildRollSlots(1234);
    assert.deepEqual(thousand.map(s=>s.kind==="digit" ? s.current : ","),["1",",","2","3","4"]);
  });

  await t.test("限时优惠按商品生效，过期和手动关闭后隐藏，售价保持不变", async () => {
    const path = "/api/admin/product-promotion";
    const key = "museOld";
    const offer = {key,enabled:true,label:"限时优惠",endsAt:Date.now()+60000};
    const catalog = async () => (await call("/api/catalog/custom")).data;
    const before = await catalog();
    assert.equal((await call(path,offer)).status,401);
    assert.equal((await call(path,{...offer,endsAt:1},session)).status,400);
    assert.equal((await call(path,{...offer,key:"unknownProduct"},session)).status,400);
    assert.equal((await call(path,offer,session)).status,200);
    const active = await catalog();
    assert.deepEqual(active.promotions,{[key]:{label:offer.label,endsAt:offer.endsAt}});
    assert.deepEqual(active.prices,before.prices);
    assert.deepEqual((await call("/api/admin/catalog",undefined,session)).data.products.find(p=>p.key===key).promotion,active.promotions[key]);
    await db.prepare("UPDATE product_promotions SET endsAt=1 WHERE productKey=?").bind(key).run();
    assert.deepEqual((await catalog()).promotions,{});
    assert.equal((await call(path,offer,session)).status,200);
    assert.equal((await call(path,{key,enabled:false},session)).status,200);
    assert.deepEqual((await catalog()).promotions,{});
  });

  await t.test("优惠单价用于结算，结束后拒绝旧报价且保留已下单金额", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const path = "/api/admin/product-promotion";
    const key="museWarranty";
    const offer={key,enabled:true,label:"限时优惠",priceCents:699,endsAt:Date.now()+60000};
    for (const priceCents of [0,0.5,800,900]) {
      assert.equal((await call(path,{...offer,priceCents},session)).status,400);
    }
    assert.equal((await call(path,offer,session)).status,200);
    assert.equal((await call("/api/catalog/custom")).data.promotions[key].priceCents,699);
    const order={product:"muse",planId:"warranty",expectedUnitPriceCents:699,quantity:2,
      method:"wechat",email:"promo@example.com",acceptedTerms:true,requestId:randomUUID()};
    const first=await call("/api/orders",order);
    assert.equal(first.status,201);
    assert.equal(first.data.amountCents,1398);
    assert.equal((await call(path,{...offer,priceCents:599},session)).status,200);
    assert.equal((await call("/api/orders",{...order,requestId:randomUUID()})).status,409);
    assert.equal((await call("/api/orders",{...order,requestId:randomUUID(),expectedUnitPriceCents:599})).data.amountCents,1198);
    await db.prepare("UPDATE product_promotions SET endsAt=1 WHERE productKey=?").bind(key).run();
    assert.equal((await call("/api/orders",order)).data.amountCents,1398);
    assert.equal((await call("/api/orders",{...order,requestId:randomUUID(),expectedUnitPriceCents:800})).data.amountCents,1600);
    assert.equal((await call(path,offer,session)).status,200);
    assert.equal((await call(path,{key,enabled:false},session)).status,200);
    assert.equal((await call("/api/orders",{...order,requestId:randomUUID()})).status,409);
  });

  await t.test("店主可在商品目录修改内置与自定义商品售价并同步前端、下单与代理端", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    assert.equal((await call("/api/admin/product-price",{key:"museOld",priceCents:1680})).status,401);
    assert.equal((await call("/api/admin/product-price",{key:"museOld",priceCents:0},session)).status,400);
    assert.equal((await call("/api/admin/product-price",{key:"museOld",priceCents:12.5},session)).status,400);
    assert.equal((await call("/api/admin/product-price",{key:"unknownProduct",priceCents:1000},session)).status,400);
    try {
      const updated = await call("/api/admin/product-price",{key:"museOld",priceCents:1680},session);
      assert.equal(updated.status,200);
      assert.equal(updated.data.priceCents,1680);
      const adminCatalog = (await call("/api/admin/catalog",undefined,session)).data;
      assert.equal(adminCatalog.products.find(p=>p.key==="museOld").priceCents,1680);
      const publicCatalog = (await call("/api/catalog/custom")).data;
      assert.equal(publicCatalog.prices.museOld,1680);
      const agentCatalog = (await call("/api/admin/agents",undefined,session)).data;
      assert.equal(agentCatalog.products.find(p=>p.productKey==="museOld").priceCents,1680);
      const stale = await call("/api/orders",{product:"muse",planId:"museOld",expectedUnitPriceCents:1200,email:"stale-price@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()});
      assert.equal(stale.status,409);
      const fresh = await call("/api/orders",{product:"muse",planId:"museOld",expectedUnitPriceCents:1680,email:"new-price@example.com",method:"alipay",acceptedTerms:true,requestId:randomUUID()});
      assert.equal(fresh.status,201);
      assert.equal(fresh.data.amountCents,1680);

      const tokenUpdate = await call("/api/admin/product-price",{key:"token:300亿 Token",priceCents:4500},session);
      assert.equal(tokenUpdate.status,200);
      const tokenOrder = await call("/api/orders",{product:"muse-token",planId:"300",email:"token@example.com",inviteCode:"PRICE-INV",expectedUnitPriceCents:4500,method:"wechat",acceptedTerms:true,requestId:randomUUID()});
      assert.equal(tokenOrder.status,201);
      assert.equal(tokenOrder.data.amountCents,4500);
    } finally {
      await db.prepare("DELETE FROM product_price_overrides").run();
    }
  });

  await t.test("来源会话去重、只存域名、核款成交归因与重试隔离",async()=>{
    await db.prepare("DELETE FROM rate_limits").run();
    const visit=randomUUID(),visitorId=randomUUID(),payload={id:visit,visitorId,pageView:true,referrer:"https://www.google.com/search?q=PRIVATE-QUERY",page:"/",product:"muse",device:"mobile",wechat:true};
    assert.equal((await call("/api/admin/traffic?days=7")).status,401);
    assert.equal((await call("/api/traffic",payload)).status,200);
    await call("/api/traffic",{...payload,referrer:"https://evil.example/",product:"gpt"});
    assert.equal((await call("/api/traffic",{...payload,reportedSource:"twitter"})).data.sourceRecorded,true);
    assert.equal((await call("/api/traffic",{...payload,reportedSource:"douyin"})).status,200);
    assert.equal((await call("/api/traffic",{...payload,reportedSource:"private@example.com"})).status,400);
    const saved=await db.prepare("SELECT * FROM traffic_visits WHERE id=?").bind(visit).first();
    await call("/api/traffic",{...payload,product:"claude",pageView:false});
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM traffic_views WHERE visitId=? AND product='claude'").bind(visit).first()).n,1);
    assert.equal(saved.platform,"Google");assert.equal(saved.channel,"search");assert.equal(saved.referrerHost,"www.google.com");assert.equal(saved.wechat,1);assert.doesNotMatch(JSON.stringify(saved),/PRIVATE-QUERY/);
    const orderInput={product:"muse",planId:"warranty",email:"traffic-test@shop.example",method:"alipay",acceptedTerms:true,requestId:randomUUID(),trafficId:visit};
    const created=await call("/api/orders",orderInput);assert.equal(created.status,201);
    let report=(await call("/api/admin/traffic?days=7",undefined,session)).data;
    let row=report.rows.find(x=>x.platform==="Google");assert.equal(row.visits,1);assert.equal(row.orders,1);assert.equal(row.paidOrders,0);
    await call("/api/admin/update",{id:created.data.id,action:"confirm"},session);
    await call("/api/orders",{...orderInput,trafficId:randomUUID()});
    report=(await call("/api/admin/traffic?days=7",undefined,session)).data;row=report.rows.find(x=>x.platform==="Google");assert.equal(row.paidOrders,1);assert.equal(row.revenueCents,800);assert.equal(row.convertedVisits,1);assert.doesNotMatch(JSON.stringify(report),/traffic-test|PRIVATE-QUERY/);
    assert.equal(row.payingVisitors,1);
    assert.equal(row.orderingVisitors,1);
    assert.equal(row.visitors,1);
    assert.equal(row.pageViews,2);
    assert.ok(!JSON.stringify(report).includes(visitorId));
    assert.deepEqual(report.reportedSources,[{source:"twitter",responses:1,paidOrders:1}]);
    const snapshot=async()=> (await call("/api/admin/orders",undefined,session)).data.business;
    const before=await snapshot();
    await db.prepare("INSERT INTO business_excluded_accounts(localPart) VALUES('traffic-test')").run();
    const after=await snapshot();
    assert.equal(before.total-after.total,1);
    assert.equal(before.revenueCents-after.revenueCents,800);
    const filtered=(await call("/api/admin/traffic?days=7",undefined,session)).data;
    assert.equal(filtered.rows.find(x=>x.platform==="Google").orders,0);
    assert.equal(filtered.reportedSources[0].paidOrders,0);
    assert.equal(filtered.summary.payingVisitors,0);
    const earlier=randomUUID();
    await call("/api/traffic",{...payload,id:earlier});
    await db.prepare("UPDATE traffic_visits SET createdAt=? WHERE id=?").bind(Date.now()-86400000*10,earlier).run();
    await call("/api/traffic",{...payload,id:randomUUID(),utmSource:"wechat"});
    await call("/api/traffic",{...payload,id:randomUUID(),visitorId:randomUUID()});
    await call("/api/traffic",{id:randomUUID(),visitorId:"invalid"});
    await call("/api/traffic",{...payload,pageView:false});
    for (const days of [1,7,30]) {
      const stats=(await call("/api/admin/traffic?days="+days,undefined,session)).data;
      assert.equal(stats.summary.visitors,2);
      assert.equal(stats.summary.returningVisitors,days===30 ? 0 : 1);
      assert.equal(stats.summary.unidentified,1);
      assert.equal(stats.summary.pageViews,days===30 ? 5 : 4);
      assert.equal(stats.rows.find(x=>x.platform==="wechat").visitors,1);
      assert.equal(stats.rows.find(x=>x.platform==="Google").visitors,2);
    }
    await db.prepare("DELETE FROM business_excluded_accounts WHERE localPart='traffic-test'").run();
    const detail=await call(`/api/admin/traffic-order?id=${created.data.id}`,undefined,session);assert.equal(detail.data.source.platform,"Google");
    assert.equal(detail.data.source.wechat,1);
    assert.equal(detail.data.source.referrerHost,"www.google.com");
    assert.equal((await call("/api/admin/traffic?days=-1",undefined,session)).status,400);
    assert.equal((await call("/api/traffic",{...payload,id:"bad"})).status,400);
    const absent=await call("/api/orders",{...orderInput,requestId:randomUUID(),trafficId:randomUUID()});assert.equal(absent.status,201);
    assert.equal((await call(`/api/admin/traffic-order?id=${absent.data.id}`,undefined,session)).data.source,null);
    // A quick checkout can beat its first beacon. The stored snapshot links
    // the order without waiting for that beacon or double counting a view.
    const browser=randomUUID(),prior=randomUUID(),current=randomUUID();
    await call("/api/traffic",{id:prior,visitorId:browser,pageView:true,referrer:"https://copilot.microsoft.com/path?query=PRIVATE"});
    await db.prepare("UPDATE traffic_visits SET createdAt=createdAt-60000 WHERE id=?").bind(prior).run();
    const quick=await call("/api/orders",{...orderInput,trafficId:current,requestId:randomUUID(),
      trafficContext:{visitorId:browser,pageView:true,utmSource:"user@example.com",product:"muse",page:"/admin",reportedSource:"twitter"}});
    assert.equal(quick.status,201);
    const detailPath="/api/admin/traffic-order?id="+quick.data.id;
    let src;
    for(let i=0;i<30 && !src;i++) {
      src=(await call(detailPath,undefined,session)).data.source;
      if(!src) await new Promise(resolve=>setTimeout(resolve,15));
    }
    assert.equal(src.channel,"unknown");
    assert.equal(src.landingPage,"/");
    assert.equal(src.firstPlatform,"Microsoft Copilot");
    assert.equal(src.previousPlatform,"Microsoft Copilot");
    assert.equal(src.reportedSource,null);
    assert.doesNotMatch(JSON.stringify(src),/PRIVATE|user@example/);
    assert.ok(!JSON.stringify(src).includes(browser));
    await call("/api/traffic",{id:current,visitorId:browser,pageView:true});
    assert.equal((await db.prepare("SELECT pageViews FROM traffic_visits WHERE id=?").bind(current).first()).pageViews,1);
    const coverage=(await call("/api/admin/traffic?days=7",undefined,session)).data;
    assert.ok(coverage.coverage.previous>=1);
    assert.equal(Object.values(coverage.coverage).reduce((sum,n)=>sum+n,0),coverage.summary.visits);
    await db.prepare("UPDATE traffic_visits SET createdAt=createdAt-31*86400000 WHERE id=?").bind(prior).run();
    assert.equal((await call(detailPath,undefined,session)).data.source.previousPlatform,null);
  });


  await t.test("Gemini 零库存可付款，早鸟名额按份核款，卡密备齐后安全发货", async () => {
    const initialReads=geminiStockReads;
    await db.prepare("DELETE FROM rate_limits").run();
    const payload = {
      product: "gpt", planId: "geminiPro3m", email: "gemini-buyer@example.com",
      method: "alipay", acceptedTerms: true, expectedUnitPriceCents: 4900,
    };
    const buy = (overrides = {}) => call("/api/orders", { ...payload, requestId: randomUUID(), ...overrides });
    const offer = async () => (await call("/api/catalog/gemini")).data;
    assert.deepEqual(await offer(), { unitPriceCents: 4900, available: 10, sold: 0, earlyBird: true, earlyBirdHeld: false, earlyRemaining: 100, supplierStock: "in_stock" });

    const historical = await buy();
    assert.equal(historical.status, 201);
    assert.equal(historical.data.amountCents, 4900);
    assert.equal(historical.data.status, "pending");
    assert.equal(historical.data.qrImageUrl, "/api/payment-qr/alipay");
    const external = { id: historical.data.id, checked:true, note:"核对买家已经收到兑换码" };
    assert.equal((await call("/api/admin/confirm-external-delivery", external, session)).status, 409);
    assert.equal((await call("/api/admin/update", { id: historical.data.id, action: "confirm" }, session)).status, 200);
    await db.prepare("UPDATE orders SET supplierProvider=NULL WHERE id=?").bind(historical.data.id).run();
    assert.equal((await call("/api/admin/supplier-preview", { id: historical.data.id }, session)).status, 409);
    assert.equal((await call("/api/admin/confirm-external-delivery", external, session)).status, 200);
    assert.equal((await call("/api/admin/confirm-external-delivery", external, session)).status, 409);

    const stock = { cards: "TEST-GEMINI-A\nTEST-GEMINI-B\nTEST-GEMINI-C", redeemUrl: "https://example.com/redeem-gemini" };
    assert.equal((await call("/api/admin/gemini-inventory", stock)).status, 401);

    // Seed enough confirmed units to put the next early-bird order at the price boundary.
    const usedCodes = new Set((await db.prepare("SELECT code FROM orders").all()).results.map(row => row.code));
    const freeCodes = Array.from({ length: 10000 }, (_, i) => String(i).padStart(4, "0")).filter(code => !usedCodes.has(code));
    for (let i = 0; i < 10; i++) {
      const quantity = i === 9 ? 8 : 10;
      await db.prepare(`INSERT INTO orders(id,requestHash,inputHash,tokenHash,code,product,title,amountCents,target,
        method,status,createdAt,expiresAt,paidAt,updatedAt,supplierPlan,quantity)
        SELECT ?,?,?,?,?,'gpt',title,?,target,method,'complete',createdAt,expiresAt,paidAt,updatedAt,supplierPlan,?
        FROM orders WHERE id=?`).bind(randomUUID(),randomUUID(),randomUUID(),randomUUID(),freeCodes[i],quantity*4900,quantity,historical.data.id).run();
    }
    assert.equal((await offer()).sold, 99);
    assert.equal((await buy({ quantity: 2, amountCents: 1 })).status, 409);
    const attempts = [randomUUID(), randomUUID()];
    const simultaneous = await Promise.all(attempts.map(requestId => buy({ requestId, amountCents: 1 })));
    assert.deepEqual(simultaneous.map(result => result.status).sort(), [201, 409]);
    const winner = simultaneous.findIndex(result => result.status === 201);
    const early = simultaneous[winner].data;
    assert.equal(early.planId, "geminiPro3m");
    assert.equal(early.amountCents, 4900);
    assert.equal((await offer()).earlyBirdHeld, true);
    assert.equal((await call("/api/orders/report", { id: early.id, token: early.token, remarkConfirmed: true })).data.status, "reported");
    assert.equal((await offer()).unitPriceCents, 12000);
    const regular = await buy({ expectedUnitPriceCents: 12000, quantity: 2 });
    assert.equal(regular.status, 201);
    assert.equal(regular.data.amountCents, 24000);
    assert.equal((await offer()).available, 10);
    assert.equal((await call("/api/admin/update", { id: regular.data.id, action: "confirm" }, session)).status, 200);
    assert.equal((await call("/api/admin/update", { id: early.id, action: "confirm" }, session)).status, 200);
    assert.equal((await call("/api/admin/update", { id: early.id, action: "confirm" }, session)).status, 409);
    assert.equal((await offer()).earlyBirdHeld, false);
    assert.equal((await offer()).sold, 102);
    assert.equal((await buy()).status, 409);
    assert.equal((await buy({ requestId: attempts[winner] })).data.amountCents, 4900);
    assert.equal(geminiStockReads-initialReads, 1);

    assert.deepEqual((await call("/api/admin/gemini-inventory", stock, session)).data, { added: 3, skipped: 0 });
    assert.deepEqual((await call("/api/admin/gemini-inventory", stock, session)).data, { added: 0, skipped: 3 });
    const purchaseCount = supplierPurchases;
    const preview = await call("/api/admin/supplier-preview", { id: regular.data.id }, session);
    assert.equal(preview.data.inventory, true);
    const deliver = id => call("/api/admin/supplier-deliver", { id, expectedInventory: true, expectedGoodsNo: preview.data.goodsNo }, session);
    await Promise.all([deliver(early.id), deliver(regular.data.id)]).then(results =>
      assert.deepEqual(results.map(result => result.status), [200, 200]));
    assert.equal((await deliver(regular.data.id)).status, 409);
    assert.equal(supplierPurchases, purchaseCount);
    const mail = sentMessages.filter(entry => entry.to === payload.email && entry.purpose === "buyer_delivery" && entry.id.startsWith("supplier-delivery:"));
    assert.equal(mail.length, 2);
    assert.ok(mail.every(entry => entry.text.includes(stock.redeemUrl)));
    for (const card of stock.cards.split("\n")) assert.equal(mail.filter(entry => entry.text.includes(card)).length, 1);

    const apiOrder = await buy({ expectedUnitPriceCents:12000, quantity:2 });
    const id = apiOrder.data.id;
    const previewApi = () => call("/api/admin/supplier-preview",{id},session);
    assert.equal((await previewApi()).status,409);
    assert.equal((await call("/api/admin/update",{id,action:"confirm"},session)).status,200);
    const quote = (await previewApi()).data;
    assert.equal(quote.goodsNo,leadxusProducts.geminiPro3m.id);
    assert.equal(quote.usd,"4.42");
    const purchase = {id,expectedGoodsNo:quote.goodsNo,expectedMicros:quote.micros,expectedVariantId:quote.variantId};
    const send = data => call("/api/admin/supplier-deliver",data,session);
    assert.equal((await send({...purchase,expectedMicros:"1"})).status,409);
    assert.equal(leadxusOrders.has(id),false);
    const before = leadxusOrders.size;
    leadxusTimeout=true;
    assert.equal((await send(purchase)).status,502);
    leadxusTimeout=false;
    assert.equal((await send({id})).status,200);
    assert.equal((await send({id})).status,409);
    assert.equal(leadxusOrders.size,before+1);
    const message = sentMessages.filter(entry=>entry.to===payload.email && entry.purpose==="buyer_delivery" && entry.id==="supplier-delivery:"+id).at(-1);
    assert.ok(message.text.includes("CDK-fixture-code") && message.text.includes("CDK-fixture-1-code"));
    assert.ok(message.html.includes("https://bullshit.services/g3m"));
    assert.doesNotMatch(message.html,/upstream-brand|tal\.leadxus/);
    assert.equal((await db.prepare("SELECT costCents FROM order_procurement_cost WHERE orderId=?").bind(id).first()).costCents,2964);
  });
  await t.test("邮箱查单必须验证，凭证单次使用，仅查看本邮箱已发送的交付正文", async () => {
    await db.prepare("DELETE FROM rate_limits").run();
    const email=randomUUID()+"@example.com";
    const first=await call("/api/orders",{...input,email,requestId:randomUUID()});
    const second=await call("/api/orders",{product:"muse",method:"wechat",acceptedTerms:true,email,requestId:randomUUID()});
    const other=await call("/api/orders",{...input,email:"unrelated@example.com",requestId:randomUUID()});
    assert.equal(first.status,201);assert.equal(second.status,201);assert.equal(other.status,201);
    const query=payload=>call("/api/orders/email",{email,...payload});
    const send=()=>query({action:"send"});
    const messages=()=>sentMessages.filter(m=>m.id?.startsWith("history:") && m.to===email);
    const issue=async()=>{
      const result=await send();
      assert.equal(result.status,200);
      assert.deepEqual(Object.keys(result.data),["id"]);
      for(let n=0;n<80 && !messages().some(m=>m.id==="history:"+result.data.id);n++) await new Promise(r=>setTimeout(r,10));
      const code=messages().find(m=>m.id==="history:"+result.data.id)?.text.match(/\b\d{6}\b/)?.[0];
      assert.ok(code);
      return {id:result.data.id,code,action:"verify"};
    };
    const age=ms=>db.prepare("UPDATE order_email_challenges SET issuedAt=issuedAt-?").bind(ms).run();
    assert.equal((await query({})).status,403);
    assert.equal((await query({action:"send",email:"bad"})).status,400);
    const challenge=await issue();
    assert.equal((await send()).status,429);
    assert.equal((await query({...challenge,email:"unrelated@example.com"})).status,400);
    const wrong={...challenge,code:challenge.code==="111111"?"222222":"111111"};
    for(let n=0;n<5;n++) assert.equal((await query(wrong)).status,400);
    assert.equal((await query(challenge)).status,400);
    await age(61000);
    const expired=await issue();
    await age(301000);
    assert.equal((await query(expired)).status,400);
    const prior=await issue();
    await age(61000);
    const current=await issue();
    assert.equal((await query(prior)).status,400);
    const verified=await Promise.all([query({...current,email:" "+email.toUpperCase()+" "}),query(current)]);
    assert.deepEqual(verified.map(r=>r.status).sort(),[200,400]);
    const {orders,access}=verified.find(r=>r.status===200).data;
    assert.deepEqual(orders.map(o=>o.code).sort(),[first.data.code,second.data.code].sort());
    for(const row of orders) assert.deepEqual(Object.keys(row).sort(),["amountCents","code","createdAt","quantity","status","title"]);
    const statuses=extra=>query({action:"statuses",access,...extra});
    assert.equal((await statuses({access:randomUUID()})).status,403);
    assert.equal((await statuses({email:"unrelated@example.com"})).status,403);
    const delivery=extra=>query({action:"delivery",access,orderCode:first.data.code,...extra});
    assert.equal((await delivery()).status,403);
    for (const row of [first.data,second.data,other.data]) {
      await db.prepare("UPDATE orders SET status='complete',paidAt=1,completedAt=2 WHERE id=?").bind(row.id).run();
      for(const state of ["sent","unknown","contact_sent","confirmed","sending"]) {
        await db.prepare("INSERT INTO delivery_history(id,orderId,text,state,createdAt) VALUES(?,?,?,?,1)").bind(randomUUID(),row.id,"sample-"+row.code+"-"+state,state).run();
      }
    }
    const updated = (await statuses()).data.orders;
    assert.deepEqual(updated.map(o=>o.code).sort(),orders.map(o=>o.code).sort());
    for (const item of updated) assert.deepEqual(item,{code:item.code,status:"complete"});
    assert.equal((await delivery({access:randomUUID()})).status,403);
    assert.equal((await delivery({email:"unrelated@example.com",orderCode:other.data.code})).status,403);
    assert.equal((await delivery({orderCode:other.data.code})).status,403);
    for(const row of [first.data,second.data]) {
      assert.deepEqual((await delivery({orderCode:row.code})).data,{messages:["sample-"+row.code+"-sent"]});
    }
    await age(301000);
    assert.equal((await delivery()).status,403);
    assert.equal((await statuses()).status,403);
    const fresh=await query(await issue());
    const view={access:fresh.data.access};
    assert.equal((await delivery(view)).status,200);
    assert.equal((await query({action:"end",...view})).status,200);
    assert.equal((await delivery(view)).status,403);
    const absent=await query({action:"send",email:randomUUID()+"@example.com"});
    assert.deepEqual(Object.keys(absent.data),["id"]);
    assert.equal(messages().length,5);
    for(let i=0;i<3;i++) await query({action:"send",email:randomUUID()+"@example.com"});
    assert.equal((await send()).status,429);
  });
  await t.test("全站皮肤仅店主可改，过期版本不覆盖新设置", async () => {
    const path = "/api/admin/skin";
    const original = {skin:"goat",revision:1};
    assert.deepEqual((await call("/api/skin")).data, original);
    assert.equal((await call(path, original)).status, 401);
    assert.equal((await call(path, {skin:"unknown",revision:1}, session)).status, 400);
    assert.equal((await call(path, {skin:"classic"}, session)).status, 400);
    const saved = await call(path, {skin:"classic",revision:1}, session);
    assert.deepEqual(saved.data, {skin:"classic",revision:2});
    assert.equal((await call(path, original, session)).status, 409);
    assert.deepEqual((await call("/api/skin")).data, saved.data);
    assert.deepEqual((await call(path, {skin:"goat",revision:2}, session)).data, {skin:"goat",revision:3});
  });
  await t.test("仅店主能修改完整、不重复的商城分类顺序",async()=>{
    const tabs=["gemini","muse","gmail","gpt","mail","claude"];
    const url="/api/admin/navigation";
    assert.equal((await call(url,{tabs})).status,401);
    assert.equal((await call(url,{tabs:[...tabs.slice(1),"mail"]},session)).status,400);
    assert.equal((await call(url,{tabs},session)).status,200);
    assert.deepEqual((await call("/api/navigation")).data.tabs,tabs);
  });
  await t.test("店主管理售罄与暂停，Claude 单价和既有订单保持一致",async()=>{
    await db.prepare("DELETE FROM rate_limits").run();
    for (const sql of readFileSync("scripts/launch-claude.sql","utf8").split(";").filter(s=>s.trim())) await db.prepare(sql).run();
    for (const sql of readFileSync("scripts/launch-claude-korea.sql","utf8").split(";").filter(s=>s.trim())) await db.prepare(sql).run();
    const url="/api/admin/product-sale-state", gemini="geminiPro3m";
    const change=(key,state)=>call(url,{key,state},session);
    const buy=(planId,extra={})=>call("/api/orders",{product:"gpt",planId,email:"service@example.com",
      method:"alipay",acceptedTerms:true,requestId:randomUUID(),...extra});
    assert.deepEqual((await call("/api/navigation")).data.tabs,["muse","gpt","gemini","claude","mail","gmail"]);
    assert.equal((await call(url,{key:gemini,state:"normal"})).status,401);
    assert.equal((await change("unknown","paused")).status,404);
    assert.equal((await change(gemini,"invalid")).status,400);
    assert.equal((await call("/api/catalog/gemini")).data.supplierStock,"out_of_stock");
    assert.equal((await buy(gemini)).status,409);
    const catalog=(await call("/api/admin/catalog",undefined,session)).data.products;
    assert.equal(catalog.find(p=>p.key===gemini).saleState,"soldOut");
    const {items,holds}=(await call("/api/catalog/custom")).data;
    assert.equal(holds[gemini],"soldOut");
    const offers=items.filter(p=>p.category==="Claude");
    assert.deepEqual(offers.map(p=>p.priceCents).sort((a,b)=>a-b),[9000,14000,15900]);
    for (const offer of offers) {
      const key="custom:"+offer.id, requestId=randomUUID();
      if (offer.title.includes("KYC")) {
        assert.equal(holds[key],"paused");
        assert.equal((await buy(key)).status,409);
        assert.equal((await change(key,"normal")).status,200);
      } else assert.equal(holds[key],undefined);
      const stalePrice = offer.priceCents === 14000 ? 9000 : 1;
      assert.equal((await buy(key,{expectedUnitPriceCents:stalePrice})).status,409);
      const first=await buy(key,{requestId,expectedUnitPriceCents:offer.priceCents});
      assert.equal(first.status,201);
      assert.equal(first.data.amountCents,offer.priceCents);
      assert.equal((await change(key,"paused")).status,200);
      assert.equal((await buy(key)).status,409);
      assert.equal((await buy(key,{requestId})).data.id,first.data.id);
      assert.equal((await change(key,"normal")).status,200);
      assert.equal((await buy(key)).status,201);
    }
    for (const key of ["museWarranty","museOld","token:300亿 Token"]) {
      assert.equal((await change(key,"soldOut")).status,200);
      const blocked=await call("/api/orders",{...input,requestId:randomUUID(),email:"service@example.com",
        product:key.startsWith("token:")?"muse-token":"muse",planId:key==="museWarranty"?"warranty":key==="museOld"?key:"300"});
      assert.equal(blocked.status,409);
      assert.equal((await change(key,"normal")).status,200);
    }
    assert.equal((await change(gemini,"normal")).status,200);
    assert.equal((await buy(gemini,{expectedUnitPriceCents:(await call("/api/catalog/gemini")).data.unitPriceCents})).status,201);
    await db.prepare("DELETE FROM rate_limits").run();
  });
  await t.test("Muse 同行、跨行、表格批量入库，删除只允许同批未占用卡密",async()=>{
    const key="museWarranty";
    const put=(cards,plan=key)=>call("/api/admin/product-stock",{key:plan,action:"import",content:"测试说明",cards},session);
    const pair=i=>"pair"+i+"@example.com----https://example.com/otp/"+i;
    const invalid=await put(pair(1)+"\nmissing@example.com");
    assert.equal(invalid.status,400);
    assert.match(invalid.data.message,/第 2 行/);
    assert.equal((await put("https://example.com/otp/2")).status,400);
    assert.equal((await put(pair(1)+"\n"+pair(1)+"x")).status,400);
    const sample=[pair(1),"邮箱：pair2@example.com\r\n\r\n接码网址：https://example.com/otp/2","pair3@example.com\thttps://example.com/otp/3","pair4@example.com | https://example.com/otp/4",pair(1)];
    const cards=sample.concat(Array.from({length:495},(_,i)=>pair(i+5))).join("\n");
    assert.deepEqual((await put(cards)).data,{added:499,skipped:1});
    assert.deepEqual((await put("pair2@example.com\nhttps://example.com/otp/2","muse310")).data,{added:0,skipped:1});
    const product="owner:museWarranty";
    const {tradeNo}=await db.prepare("SELECT tradeNo FROM inventory_cards WHERE product=? AND card=?").bind(product,pair(1)).first();
    const list=async()=> (await call("/api/admin/inventory-cards",{product,tradeNo},session)).data.items;
    const rows=await list();
    assert.equal(rows.length,499);
    assert.ok(rows.some(r=>r.card===pair(2)));
    const ids=rows.map(r=>r.id);
    const path="/api/admin/inventory-delete";
    const remove=(selected,extra={})=>call(path,{product,tradeNo,ids:selected,...extra},session);
    assert.equal((await call(path,{product,tradeNo,ids})).status,401);
    assert.equal((await remove(ids,{tradeNo:"OTHER"})).status,409);
    assert.equal((await remove([])).status,400);
    await db.prepare("UPDATE inventory_cards SET batchOrderId=(SELECT id FROM orders LIMIT 1) WHERE id=?").bind(ids[0]).run();
    assert.equal((await remove(ids)).status,409);
    assert.equal((await list()).length,498);
    await db.prepare("UPDATE inventory_cards SET batchOrderId=NULL WHERE id=?").bind(ids[0]).run();
    assert.equal((await remove([ids[0]])).data.deleted,1);
    assert.equal((await remove(ids.slice(1))).data.deleted,498);
    assert.equal((await list()).length,0);
  });
  await t.test("按商品入库、教程过期暂停、更新后仅按原库存交付一次", async () => {
    const cookie=(await call("/api/admin/login",{password})).cookie;
    const path="/api/admin/product-stock",key="gmailAccount";
    const stock=(args)=>call(path,{key,...args},cookie);
    const item={action:"import",unitCents:340,content:"旧版教程",cards:"GUIDE-FIXTURE-1\nGUIDE-FIXTURE-1",expiresOn:"2099-01-01"};
    assert.equal((await call(path,{key,...item})).status,401);
    for (const invalid of [{content:""},{content:"<b>invalid</b>"},{expiresOn:"2000-01-01"},{key:"muse310"},{key:"geminiPro3m"},{key:"unknown"}]) {
      assert.equal((await stock({...item,...invalid})).status,400);
    }
    assert.deepEqual((await stock(item)).data,{added:1,skipped:1});
    assert.deepEqual((await stock(item)).data,{added:0,skipped:2});
    const list=(await stock({action:"list"})).data;
    assert.ok(!JSON.stringify(list).includes("GUIDE-FIXTURE"));
    const batch=list.batches.find(b=>b.content===item.content);
    assert.ok(batch);
    const endpoint="/api/admin/product-supply";
    const change=options=>call(endpoint,{key,...options},cookie);
    const setCost={action:"cost",unitCents:420};
    assert.equal((await call(endpoint,{key,...setCost})).status,401);
    assert.equal((await change({...setCost,unitCents:-1})).status,400);
    assert.equal((await change(setCost)).status,200);
    const batchCost={action:"batch",product:batch.product,tradeNo:batch.tradeNo,unitCents:380};
    assert.equal((await change({...batchCost,key:"museWarranty"})).status,400);
    assert.equal((await db.prepare("SELECT costCents FROM inventory_cards WHERE tradeNo=?").bind(batch.tradeNo).first()).costCents,340);
    assert.equal((await change(batchCost)).data.updated,1);
    const update={action:"update",product:batch.product,tradeNo:batch.tradeNo,updatedAt:batch.updatedAt,content:"更新后的使用教程 https://example.com/help"};
    assert.equal((await stock({...update,key:"codexPhone"})).status,400);
    const email="stock-guide@example.com";
    const {id}=(await call("/api/orders",{product:"gpt",planId:key,email,method:"wechat",acceptedTerms:true,requestId:randomUUID()})).data;
    const preview=()=>call("/api/admin/supplier-preview",{id},cookie);
    const deliver=()=>call("/api/admin/supplier-deliver",{id,expectedGoodsNo:batch.product,expectedInventory:true},cookie);
    assert.equal((await deliver()).status,409);
    assert.equal((await call("/api/admin/update",{id,action:"confirm"},cookie)).status,200);
    const toggle=enabled=>change({action:"upstream",enabled});
    assert.equal((await toggle(false)).status,200);
    const getCost=()=>db.prepare("SELECT source,costCents FROM order_procurement_cost WHERE orderId=?").bind(id).first();
    assert.deepEqual(await getCost(),{source:"fixed",costCents:420});
    assert.equal((await call("/api/admin/supplier-preview",{id,directPurchase:true},cookie)).status,409);
    assert.equal((await call("/api/admin/supplier-deliver",{id,directPurchase:true},cookie)).status,409);
    assert.deepEqual((await call("/api/admin/catalog-suppliers",{key},cookie)).data.items,[]);
    assert.equal((await preview()).data.goodsNo,batch.product);
    await db.prepare("UPDATE inventory_guides SET expiresOn='2000-01-01' WHERE tradeNo=?").bind(batch.tradeNo).run();
    assert.equal((await preview()).status,409);
    assert.equal((await deliver()).status,409);
    assert.equal(leadxusOrders.has(id),false);
    const held=(await call("/api/admin/catalog",undefined,cookie)).data.products.find(p=>p.key===key);
    assert.ok(held.batches.some(b=>b.tradeNo===batch.tradeNo && b.expired));
    assert.equal((await stock(update)).status,200);
    assert.equal((await stock(update)).status,409);
    assert.equal((await deliver()).status,200);
    assert.equal((await deliver()).status,409);
    const mails=sentMessages.filter(m=>m.purpose==="buyer_delivery" && m.to===email);
    assert.equal(mails.length,1);
    assert.deepEqual(await getCost(),{source:"fixed",costCents:420});
    assert.equal((await change(batchCost)).status,409);
    const fixtureRows=[
      ["guide-cost-a",batch.product,"bulk-first",null],
      ["guide-cost-b",batch.product,"bulk-second",null],
      ["guide-cost-reserved",batch.product,"bulk-second",id],
      ["guide-cost-other","owner:museWarranty","bulk-first",null],
    ];
    for (const [cardId,product,tradeNo,batchOrderId] of fixtureRows) {
      await db.prepare(`INSERT INTO inventory_cards(id,product,tradeNo,card,cardHash,batchOrderId,costCents,createdAt)
        VALUES(?,?,?,?,?,?,340,?)`).bind(cardId,product,tradeNo,cardId,cardId,batchOrderId,Date.now()).run();
    }
    try {
      const bulk={action:"all-batches",unitCents:390};
      assert.equal((await call(endpoint,{key,...bulk})).status,401);
      assert.equal((await change({...bulk,unitCents:null})).status,400);
      assert.deepEqual((await change(bulk)).data,{updated:2});
      const costs=await db.prepare("SELECT id,costCents FROM inventory_cards WHERE id LIKE 'guide-cost-%' ORDER BY id").all();
      assert.deepEqual(costs.results.map(row=>row.costCents),[390,390,340,340]);
      assert.equal((await db.prepare("SELECT unitCents FROM product_supply WHERE productKey=?").bind(key).first()).unitCents,420);
      assert.deepEqual(await getCost(),{source:"fixed",costCents:420});
    } finally {
      await db.prepare("DELETE FROM inventory_cards WHERE id LIKE 'guide-cost-%'").run();
    }
    assert.equal((await toggle(true)).status,200);
    assert.equal((await change({...setCost,unitCents:null})).status,200);
    assert.match(mails[0].text,/GUIDE-FIXTURE-1/);
    assert.match(mails[0].text,/更新后的使用教程/);
    assert.doesNotMatch(mails[0].text,/旧版教程/);
    assert.equal(leadxusOrders.has(id),false);
  });
  await t.test("老号零库存按销售状态接单与手动发货，入库后可发老号库存且不采购新号或 CDK", async () => {
    const cookie=(await call("/api/admin/login",{password})).cookie;
    await db.prepare("DELETE FROM rate_limits").run();
    const before=[supplierPurchases,leadxusOrders.size,motherPosts];
    const key="museOld", email="old-buyer@example.com";
    const create=()=>call("/api/orders",{...input,product:"muse",planId:key,email,requestId:randomUUID()});
    const available=async()=> (await call("/api/availability")).data.stock.museOld;
    assert.equal(await available(),true);
    const manualOrder=await create();
    assert.equal(manualOrder.status,201);
    assert.equal(manualOrder.data.amountCents,1200);
    assert.match(manualOrder.data.title,/超稳老号/);
    assert.equal((await call("/api/admin/update",{id:manualOrder.data.id,action:"confirm"},cookie)).status,200);
    assert.equal((await call("/api/admin/supplier-preview",{id:manualOrder.data.id},cookie)).status,409);
    assert.equal((await call("/api/admin/send-delivery",{id:manualOrder.data.id,card:"manual-old@example.com\nhttps://example.com/otp/manual"},cookie)).status,200);
    const manualMail=sentMessages.findLast(m=>m.to===email && m.purpose==="buyer_delivery");
    assert.match(manualMail.text,/manual-old@example\.com/);
    assert.match(manualMail.text,/封号可补/);
    assert.match(manualMail.text,/邀请 30 人/);
    assert.equal((await call("/api/admin/product-sale-state",{key,state:"soldOut"},cookie)).status,200);
    assert.equal(await available(),false);
    assert.equal((await create()).status,409);
    assert.equal((await call("/api/admin/product-sale-state",{key,state:"normal"},cookie)).status,200);
    const template=(await call("/api/admin/product-stock",{action:"list",key},cookie)).data.template;
    const stock=await call("/api/admin/product-stock",{action:"import",key,content:template,cards:"older@example.com\nhttps://example.com/otp/older"},cookie);
    assert.equal(stock.data.added,1);
    assert.equal(await available(),true);
    assert.equal((await call("/api/availability?category=muse")).data.stock.museOld,true);
    assert.equal((await call("/api/admin/agents",undefined,cookie)).data.products.find(p=>p.productKey==="museOld").available,true);
    const created=await create();
    assert.equal(created.status,201);
    const {id,title,amountCents}=created.data;
    assert.match(title,/超稳老号/);
    assert.equal(amountCents,1200);
    const product="owner:museOld";
    const item=await db.prepare("SELECT id,tradeNo FROM inventory_cards WHERE product=?").bind(product).first();
    assert.equal((await call("/api/admin/inventory-delete",{product,tradeNo:item.tradeNo,ids:[item.id]},cookie)).status,409);
    const deliver=extra=>call("/api/admin/supplier-deliver",{id,expectedInventory:true,expectedGoodsNo:product,...extra},cookie);
    assert.equal((await deliver()).status,409);
    assert.equal((await call("/api/admin/update",{id,action:"confirm"},cookie)).status,200);
    assert.equal((await deliver({directPurchase:true})).status,409);
    assert.equal((await call("/api/admin/supplier-preview",{id},cookie)).data.goodsNo,product);
    assert.equal((await deliver()).status,200);
    assert.equal((await deliver()).status,409);
    const mail=sentMessages.findLast(m=>m.to===email && m.purpose==="buyer_delivery");
    assert.match(mail.text,/older@example\.com/);
    assert.match(mail.text,/封号可补/);
    assert.doesNotMatch(mail.text,/7 天|CDK|绝版号/);
    assert.deepEqual([supplierPurchases,leadxusOrders.size,motherPosts],before);
  });

  await t.test("绝版号零库存接单，核款后仅手动交付，失败与重复提交均不自动采购", async () => {
    const cookie = (await call("/api/admin/login", {password})).cookie;
    const before = [supplierPurchases, motherPosts, leadxusOrders.size];
    await db.prepare("DELETE FROM rate_limits").run();
    for (const serial of [1,2]) {
      const email = "limited"+serial+"@example.com";
      const {id,amountCents} = (await call("/api/orders", {...input, product:"muse", planId:"muse310", email, requestId:randomUUID()})).data;
      assert.equal(amountCents,5500);
      const card = "fixture@example.com----https://example.com/otp 30 次 CDK 示例 https://example.com/redeem";
      const send = () => call("/api/admin/send-delivery",{id,card},cookie);
      const confirm = () => call("/api/admin/update",{id,action:"confirm"},cookie);
      assert.equal((await send()).status,409);
      assert.equal((await confirm()).status,200);
      assert.equal((await confirm()).status,409);
      for (const route of ["supplier-preview","supplier-deliver"]) {
        for (const options of [{},{directPurchase:true},{stockOnly:true}]) {
          assert.equal((await call("/api/admin/"+route,{id,...options},cookie)).status,409);
        }
      }
      assert.equal(await db.prepare("SELECT 1 FROM supplier_fulfillment WHERE orderId=?").bind(id).first(),null);
      assert.equal(await db.prepare("SELECT 1 FROM inventory_cards WHERE batchOrderId=? OR orderId=?").bind(id,id).first(),null);
      const mails = () => sentMessages.filter(m=>m.purpose==="buyer_delivery" && m.to===email);
      assert.equal(mails().length,0);
      deliveryFailure = serial===2;
      try { assert.equal((await send()).status,serial===1 ? 200 : 502); }
      finally { deliveryFailure=false; }
      assert.equal((await send()).status,409);
      if (serial===1) {
        assert.equal(mails().length,1);
        assert.ok(mails()[0].text.includes(card));
        assert.match(mails()[0].text,/兑换链接.*300 亿/);
        assert.doesNotMatch(mails()[0].text,/7 天|16688/);
        // Verify legacy pairs still protect standalone top-ups from reusing a CDK.
        await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,batchOrderId,createdAt) VALUES('legacy-pair','muse310','fixture','legacy-pair','fixture',?,1)").bind(id).run();
        await db.prepare("INSERT INTO muse310_pairs VALUES('legacy-pair',?,1,?,?)").bind(id,"TEST".repeat(5)+"0000","https://example.com/redeem").run();
      }
    }
    assert.deepEqual([supplierPurchases,motherPosts,leadxusOrders.size],before);
  });
  await t.test("300 亿纯卡密使用固定网址，拒绝已给绝版号或其他充值单的卡", async () => {
    await mf.setOptions(options("https://example.com/fixed"));
    const cookie=(await call("/api/admin/login",{password})).cookie;
    const localDb=await mf.getD1Database("DB");
    await localDb.prepare("DELETE FROM rate_limits").run();
    const create=async email=>{
      const {id}=(await call("/api/orders",{...input,planId:"300",email,requestId:randomUUID()})).data;
      await call("/api/admin/update",{id,action:"confirm"},cookie);
      return {id,expectedGoodsNo:motherId,expectedMicros:"550000",expectedVariantId:motherVariant};
    };
    const deliver=payload=>call("/api/admin/supplier-deliver",payload,cookie);
    const first=await create("token-fixed@example.com");
    missingLink=true;
    const duplicate=await deliver(first);
    assert.equal(duplicate.status,409);
    assert.match(JSON.stringify(duplicate.data),/充值卡已分配/);
    const posts=motherPosts;
    motherCode="CODE".repeat(5);
    assert.equal((await deliver({id:first.id})).status,200);
    assert.equal(motherPosts,posts);
    const sent=sentMessages.filter(m=>m.to==="token-fixed@example.com" && m.purpose==="buyer_delivery");
    assert.equal(sent.length,1);
    assert.ok(sent[0].text.includes(motherCode+"0000"));
    assert.match(sent[0].html,/https:\/\/example\.com\/fixed/);
    assert.doesNotMatch(sent[0].text,/绝版号|验证码获取地址|supplier has fulfilled/);
    const second=await create("token-duplicate@example.com");
    assert.equal((await deliver(second)).status,409);
    assert.ok(!sentMessages.some(m=>m.to==="token-duplicate@example.com" && m.purpose==="buyer_delivery"));
    assert.equal(await localDb.prepare("SELECT 1 FROM muse_cdk_issues WHERE orderId=?").bind(second.id).first(),null);
  });
  await t.test("满额赠送仅在收件人验证后建立账号，撤销和登记退款停用赠送资格", async () => {
    const database=await mf.getD1Database("DB");
    await database.prepare("DELETE FROM rate_limits").run();
    const login=(await call("/api/admin/login",{password})).cookie;
    const access=data=>call("/api/agent/access",data);
    const findAccount=email=>database.prepare("SELECT agentId,verified FROM agent_email WHERE email=?").bind(email).first();
    async function create(label,amountCents=10001,tail=0) {
      const email="bonus-"+label+"@example.com";
      const {id}=(await call("/api/orders",{...input,requestId:randomUUID()})).data;
      assert.ok(id);
      await database.prepare("UPDATE orders SET amountCents=?,paymentTailCents=?,contactEmail=? WHERE id=?")
        .bind(amountCents,tail || null,email,id).run();
      const result=await call("/api/admin/update",{id,action:"confirm",checked:true},login);
      assert.equal(result.status,200);
      const {paidAt}=await database.prepare("SELECT paidAt FROM orders WHERE id=?").bind(id).first();
      const cancel=()=>call("/api/admin/update",{id,action:"cancel_confirmation",checked:true,paidAt},login);
      return {id,email,cancel};
    }
    for (const [amount,tail] of [[10000,0],[10001,1]]) {
      const row=await create("boundary-"+tail,amount,tail);
      assert.equal(await database.prepare("SELECT 1 FROM partner_bonus_claims WHERE orderId=?").bind(row.id).first(),null);
    }
    async function invitation(row) {
      for(let i=0;i<60;i++){
        const token=sentMessages.find(item=>item.to===row.email && item.text.includes("#activate="))?.text.match(/#activate=([a-f0-9-]+)/)?.[1];
        if(token) return token;
        await new Promise(resolve=>setTimeout(resolve,20));
      }
      throw Error("missing bonus invitation");
    }
    const first=await create("first");
    const token=await invitation(first);
    assert.equal(sentMessages.find(item=>item.to===first.email && item.id.startsWith("bonus:")).purpose,"buyer_delivery");
    assert.equal(await findAccount(first.email),null);
    assert.equal(await database.prepare("SELECT 1 FROM partner_applications WHERE email=?").bind(first.email).first(),null);
    const confirm=()=>access({action:"activate",token});
    const accepted=await Promise.all([confirm(),confirm()]);
    assert.deepEqual(accepted.map(r=>r.status).sort(),[200,400]);
    const account=await findAccount(first.email);
    assert.equal(account.verified,1);
    const membership=await database.prepare("SELECT tier,rateBps,orderId FROM paid_partners WHERE agentId=?").bind(account.agentId).first();
    assert.deepEqual(membership,{tier:"partner-basic",rateBps:2000,orderId:first.id});
    assert.equal((await first.cancel()).status,200);
    assert.equal(await database.prepare("SELECT 1 FROM active_agent_links WHERE id=?").bind(account.agentId).first(),null);
    assert.equal(await database.prepare("SELECT 1 FROM agent_sessions WHERE agentId=?").bind(account.agentId).first(),null);
    const cancelled=await create("cancelled");
    const cancelledToken=await invitation(cancelled);
    assert.equal((await cancelled.cancel()).status,200);
    assert.equal((await access({action:"activate",token:cancelledToken})).status,400);
    assert.equal(await findAccount(cancelled.email),null);

    const refunded=await create("refund");
    const oldLink=await invitation(refunded);
    const email=refunded.email;
    assert.equal((await access({action:"email",email,send:true})).status,200);
    const code=sentMessages.findLast(item=>item.to===email && item.text.includes("验证码 "))?.text.match(/验证码 (\d+)/)?.[1];
    assert.ok(code);
    assert.equal((await access({action:"email",email,code})).status,200);
    assert.equal((await access({action:"activate",token:oldLink})).status,400);
    const verified=await findAccount(email);
    const referrer = randomUUID();
    await database.prepare("INSERT INTO agents(id,name,referralCode,status,createdAt) VALUES(?,'测试推广方',?,'active',?)")
      .bind(referrer,randomUUID().replaceAll("-",""),Date.now()).run();
    await database.prepare("INSERT INTO agent_order_attribution(orderId,agentId,productKey,commissionCents,ruleVersion,createdAt) VALUES(?,?,'muse-token:10',100,1,?)")
      .bind(refunded.id,referrer,Date.now()).run();
    const refund={orderId:refunded.id,action:"refund",reason:"本次订单已确认退还全部款项",requestId:randomUUID()};
    for (const replay of [false,true]) {
      const result=await call("/api/admin/owner-commission-action",refund,login);
      assert.equal(result.status,200);
      assert.equal(result.data.replay,replay);
    }
    assert.equal(await database.prepare("SELECT 1 FROM active_agent_links WHERE id=?").bind(verified.agentId).first(),null);
    assert.ok(await database.prepare("SELECT 1 FROM active_agent_links WHERE id=?").bind(referrer).first());
    assert.equal((await database.prepare("SELECT COUNT(*) n FROM agent_audit WHERE agentId=? AND action='membership_bonus_reversed'").bind(verified.agentId).first()).n,1);
    await database.prepare("DELETE FROM rate_limits").run();
  });
  await t.test("短信模式仅允许授权号码，验证码单次有效，网页和小程序均禁用密码", async () => {
    const a = "+12025550101", b = "+12025550102";
    await mf.setOptions(options("", {ADMIN_LOGIN_MODE:"sms",ADMIN_PHONES:a+","+b,
      ADMIN_SMS_URL:"https://sms.test/send",ADMIN_SMS_TOKEN:randomUUID()}));
    const database = await mf.getD1Database("DB");
    await database.prepare("DELETE FROM rate_limits").run();
    assert.equal((await call("/api/admin/login-mode")).data.sms,true);
    const submit = async (path,payload) => {
      const response = await mf.dispatchFetch("https://shop.example/api/admin/"+path, {
        method:"POST",headers:{"CF-Connecting-IP":"192.0.2.81",Origin:"https://shop.example","Content-Type":"application/json"},
        body:JSON.stringify(payload)
      });
      return {status:response.status,data:await response.json()};
    };
    const send = phone => submit("login-code",{phone});
    const verify = (phone,code) => submit("login",{phone,code});
    await send("+12025550103");
    assert.equal(smsOutbox.size,0);
    assert.equal((await submit("login",{password})).status,401);
    const first = await send(a);
    assert.equal(first.status,200,first.data?.message);
    assert.equal((await send(a)).status,429);
    assert.equal((await send(b)).status,200);
    assert.equal(smsOutbox.size,2);
    const code = smsOutbox.get(a);
    assert.equal((await verify(a,code === "000000" ? "111111" : "000000")).status,401);
    const attempts = await Promise.all([verify(a,code),verify(a,code)]);
    assert.deepEqual(attempts.map(r=>r.status).sort(),[200,401]);
    const mini = payload => mf.dispatchFetch("https://shop.example/api/admin/mini-login",
      {method:"POST",headers:{"Content-Type":"application/json","CF-Connecting-IP":"192.0.2.82"},body:JSON.stringify(payload)});
    assert.equal((await mini({password})).status,401);
    assert.equal((await mini({phone:b,code:smsOutbox.get(b)})).status,200);
    await database.prepare("UPDATE admin_sms SET issued=0").run();
    await send(a);
    await database.prepare("UPDATE admin_sms SET issued=0").run();
    assert.equal((await verify(a,smsOutbox.get(a))).status,401);
  });
  await t.test("两位店主分别绑定，短信、动态码、恢复码和设备按本人隔离",async()=>{
    const {TOTP}=await import("otpauth");
    const a="+12025550111",b="+12025550112";
    await mf.setOptions(options("",{ADMIN_LOGIN_MODE:"sms",ADMIN_PHONES:a+","+b,
      ADMIN_SMS_URL:"https://sms.test/send",ADMIN_SMS_TOKEN:randomUUID(),
      ADMIN_FACTOR_KEY:Buffer.from(randomUUID().replaceAll("-","")).toString("base64")}));
    const db=await mf.getD1Database("DB");
    const request=async(path,payload,cookie="")=>{
      const response=await mf.dispatchFetch("https://shop.example/api/admin/"+path,{method:"POST",
        headers:{"CF-Connecting-IP":"192.0.2.83",Origin:"https://shop.example","Content-Type":"application/json",Cookie:cookie},
        body:JSON.stringify(payload)});
      return {status:response.status,data:await response.json(),cookie:response.headers.get("set-cookie")?.split(";")[0]};
    };
    const login=async(phone,factor)=>{
      await db.prepare("DELETE FROM rate_limits").run();
      await db.prepare("UPDATE admin_sms SET issued=0").run();
      assert.equal((await request("login-code",{phone})).status,200);
      return request("login",{phone,code:smsOutbox.get(phone),factor});
    };
    const settings=(cookie,action="status",extra={})=>request("factors",{action,...extra},cookie);
    try {
      const old=(await login(a)).cookie, other=(await login(b)).cookie, current=(await login(a)).cookie;
      const setup=(await settings(current,"begin")).data;
      assert.equal(setup.codes?.length,8);
      const token=new TOTP({secret:setup.secret}).generate();
      assert.equal((await settings(current,"confirm",{token,id:setup.id})).status,200);
      assert.equal((await settings(old)).status,401);
      assert.equal((await settings(other)).data.enabled,false);
      assert.equal((await settings(current)).data.devices.length,1);
      assert.equal((await login(a)).status,401);
      assert.equal((await login(a,token)).status,401);
      const restored=await login(a,setup.codes[0]);
      assert.equal(restored.status,200);
      assert.equal((await settings(restored.cookie)).data.remaining,7);
      assert.equal((await login(a,setup.codes[0])).status,401);
      assert.equal((await settings(current,"others")).status,200);
      assert.equal((await settings(restored.cookie)).status,401);
      assert.equal((await settings(other)).status,200);
      assert.equal((await login(b)).status,200);
      assert.equal((await settings(current)).data.history.length,3);
      await db.prepare("UPDATE admin_devices SET created=created-301000").run();
      assert.equal((await settings(current,"export")).data.reauth,true);
      assert.equal((await settings(current,"register")).data.reauth,true);
      await db.prepare("UPDATE admin_devices SET created=created+301000").run();
      assert.equal((await settings(current,"register")).data.options.rp.id,"musetoken.store");
    } finally {
      await db.prepare("DELETE FROM admin_factors").run();
      await db.prepare("DELETE FROM rate_limits").run();
      await mf.setOptions(options());
    }
  });
  await t.test("合作申请分流、平台直属开通、失败重发和首次登录",async()=>{
    const call = client({"CF-Connecting-IP":"192.0.2.181"});
    const list="/api/admin/partner-applications", submit="/api/partner-application";
    await mf.setOptions(options("",{AGENT_SMS_ENABLED:"true",ADMIN_SMS_URL:"https://sms.test/send",ADMIN_SMS_TOKEN:randomUUID()}));
    const database=await mf.getD1Database("DB");
    try {
      await database.prepare("DELETE FROM rate_limits").run();
      const owner=(await call("/api/admin/login",{password})).cookie;
      const review=data=>call(list,data,owner);
      const id=randomUUID(), partnerId=randomUUID(), code=randomUUID().replaceAll("-","");
      const entry={id,applicant:"小林",intro:"数码分享",channel:"社群",kind:"promotion",email:"apply@example.test"};
      const api={...entry,id:randomUUID(),kind:"api",channel:"独立网站"};
      assert.equal((await call(submit,api)).status,410);
      assert.equal((await call(submit,entry)).status,410);
      const legacy = key=>database.prepare(`INSERT INTO partner_applications(id,kind,applicant,channel,intro,email,createdAt)
        VALUES(?,'promotion',?,?,?,?,?)`).bind(key,entry.applicant,entry.channel,entry.intro,entry.email,Date.now()).run();
      await legacy(id);
      await database.prepare("INSERT INTO partner_applications(id,kind,applicant,channel,intro,email,createdAt) VALUES(?,'api',?,?,?,?,?)")
        .bind(api.id,api.applicant,api.channel,api.intro,api.email,Date.now()).run();
      assert.equal((await call(list)).status,401);
      assert.equal((await review()).data.rows.length,2);
      const create={action:"approve",id,name:"小林"};
      assert.equal((await review({...create,id:api.id})).status,400);
      assert.equal((await review({action:"handle",id:api.id})).status,200);
      assert.equal((await review({...create,partnerId})).status,400);
      assert.equal((await database.prepare("SELECT COUNT(*) n FROM agents WHERE referralCode=?").bind(code).first()).n,0);
      deliveryFailure=true;
      const responses=await Promise.all([review(create),review({...create,code:randomUUID().replaceAll("-","")})]);
      assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
      assert.equal(responses.find(r=>r.status===200).data.mailState,"failed");
      deliveryFailure=false;
      const queue=(await review()).data;
      assert.equal(queue.rows.length,1);
      assert.equal(queue.rows[0].canResend,1);
      assert.equal(JSON.stringify(queue).includes("invitation"),false);
      const direct=await database.prepare("SELECT id,payeeId,partnerId,isPartner FROM active_agent_links WHERE referralCode=?").bind(queue.rows[0].referralCode).first();
      assert.equal(direct.partnerId,null);
      assert.equal(direct.isPartner,0);
      assert.equal(direct.id,direct.payeeId);
      assert.equal(queue.rows[0].parentName,null);
      const resend={action:"resend",id,mailAt:queue.rows[0].mailAt,email:"ignore@example.test"};
      delayInvitation=true;
      const start=Date.now();
      try {
        assert.equal((await review({...resend,asyncMail:true})).data.mailState,"sending");
        assert.ok(Date.now()-start<1000,"slow mail must not block the owner");
        console.log("async invitation accepted in",Date.now()-start,"ms");
        let state;
        do {
          await new Promise(resolve=>setTimeout(resolve,50));
          state=await database.prepare("SELECT mailState FROM partner_applications WHERE id=?").bind(id).first();
        } while(state.mailState==="sending" && Date.now()-start<4000);
        assert.equal(state.mailState,"sent");
        assert.ok(Date.now()-start>=1300);
      } finally { delayInvitation=false; }
      assert.equal((await review(resend)).status,409);
      const message=sentMessages.findLast(m=>m.id?.startsWith("partner-login:"));
      assert.equal(message.to,entry.email);
      assert.ok(message.html.includes("立即激活") && !message.text.includes("初始密码") && !message.text.includes(queue.rows[0].referralCode));
      const token=message.text.match(/#activate=([a-f0-9-]+)/)[1];
      const access=(data,cookie)=>call("/api/agent/access",data,cookie);
      assert.equal((await access({action:"activate",token:randomUUID()})).status,400);
      const member=await access({action:"activate",token});
      assert.equal(member.status,200);
      assert.equal((await access({action:"activate",token})).status,400);
      const me=(await call("/api/agent/me",undefined,member.cookie)).data;
      assert.equal(me.role,"agent");
      assert.equal(me.bindingRequired,false);
      assert.equal(me.emailBound,true);
      assert.equal(me.phoneBound,false);
      assert.equal((await call(list,undefined,member.cookie)).status,401);
      const login={action:"email",email:entry.email};
      assert.equal((await access({...login,send:true})).status,200);
      const otp=sentMessages.at(-1).text.match(/\d{8}/)[0];
      const second=await access({...login,code:otp});
      assert.equal(second.status,200);
      assert.equal((await access({...login,code:otp})).status,400);
      const pay={action:"payout",expectedAgentId:me.id};
      assert.equal((await call("/api/agent/withdrawals",{},second.cookie)).status,403);
      assert.equal((await access({...pay,send:true},second.cookie)).status,200);
      const proof={...pay,code:sentMessages.at(-1).text.match(/\d{8}/)[0]};
      assert.equal((await access(proof,member.cookie)).status,400);
      assert.equal((await access(proof,second.cookie)).status,200);
      assert.equal((await access(proof,second.cookie)).status,400);
      assert.equal((await call("/api/agent/withdrawals",{},second.cookie)).status,409);
      assert.equal((await call("/api/agent/withdrawals",{},second.cookie)).status,403);
      assert.equal((await access({action:"register",expectedAgentId:me.id},second.cookie)).data.options.rp.id,"musetoken.store");
      assert.equal((await access({action:"passkey"})).data.options.userVerification,"required");
      const history=(await call(list+"?filter=all&q=小林",undefined,owner)).data;
      const row=history.rows.find(r=>r.id===id);
      assert.equal(row.canResend,0);
      assert.equal((await review({...resend,mailAt:row.mailAt})).status,409);
      const remove="/api/admin/agent-delete";
      const deletion={id:me.id,status:"active",confirmed:true};
      assert.equal((await call(remove,deletion,member.cookie)).status,401);
      assert.equal((await call(remove,{...deletion,confirmed:false},owner)).status,400);
      assert.equal((await call(remove,{...deletion,status:"disabled"},owner)).status,409);
      assert.equal((await call(remove,deletion,owner)).status,200);
      assert.equal((await call(remove,deletion,owner)).status,404);
      assert.equal((await call("/api/agent/me",undefined,member.cookie)).status,401);
      assert.equal((await call("/api/referral?code="+queue.rows[0].referralCode)).data.valid,false);
      const directory=(await call("/api/admin/agents",undefined,owner)).data;
      assert.equal(directory.canDelete,true);
      assert.ok(!directory.agents.some(a=>a.id===me.id));
      assert.equal((await call("/api/admin/agent-status",{id:me.id,status:"active"},owner)).status,404);
      assert.equal((await call("/api/admin/agent-reset",{id:me.id,password:randomUUID()},owner)).status,404);
      assert.equal(await database.prepare("SELECT agentId FROM agent_email WHERE agentId=?").bind(me.id).first(),null);
      assert.equal((await database.prepare("SELECT COUNT(*) n FROM agent_audit WHERE agentId=? AND action='owner_delete'").bind(me.id).first()).n,1);
      const archived=(await call(list+"?filter=all",undefined,owner)).data.rows.find(r=>r.id===id);
      assert.ok(archived.removedAt && !archived.canResend);
      const nextId=randomUUID();
      await legacy(nextId);
      assert.equal((await review({...create,id:nextId})).status,200);
      const leader=randomUUID(),child=randomUUID();
      for(const key of [leader,child])await database.prepare("INSERT INTO agents VALUES(?,?,?,'disabled',?)").bind(key,"sample",randomUUID().replaceAll("-",""),Date.now()).run();
      await database.prepare("INSERT INTO agent_partners VALUES(?,?)").bind(leader,Date.now()).run();
      await database.prepare("INSERT INTO agent_team VALUES(?,?)").bind(child,leader).run();
      const erase=id=>call(remove,{id,status:"disabled",confirmed:true},owner);
      assert.equal((await erase(leader)).status,409);
      assert.equal((await erase(child)).status,200);
      assert.equal((await erase(leader)).status,200);
      assert.equal((await call("/api/admin/agent-status",{id:child,status:"active"},owner)).status,404);
    } finally {
      deliveryFailure=false;
      await database.prepare("DELETE FROM rate_limits").run();
      await mf.setOptions(options());
    }
  });
  await t.test("本人下单正常交付但不分佣，正常推广与既有提现不变",async()=>{
    const call=client({"CF-Connecting-IP":"192.0.2.183"});
    const database=await mf.getD1Database("DB");
    await database.prepare("DELETE FROM rate_limits").run();
    const owner=(await call("/api/admin/login",{password})).cookie;
    const create=async name=>(await call("/api/admin/agent-create",{name,password:randomUUID()},owner)).data;
    const parent=await create("上级"), child=await create("下级");
    await database.prepare("INSERT INTO agent_partners VALUES(?,?)").bind(parent.id,Date.now()).run();
    await database.prepare("INSERT INTO agent_team VALUES(?,?)").bind(child.id,parent.id).run();
    const settings="/api/admin/agent-self-email";
    const suffix=randomUUID().replaceAll("-","").slice(0,12);
    const personal={id:parent.id,email:"test.agent"+suffix+"+shop@gmail.com"};
    assert.equal((await call(settings,personal)).status,401);
    assert.equal((await call(settings,{...personal,email:"invalid"},owner)).status,400);
    assert.equal((await call(settings,personal,owner)).status,200);
    const list=(await call("/api/admin/agents",undefined,owner)).data;
    assert.equal(list.agents.find(a=>a.id===parent.id).selfEmail,personal.email);
    const checkout={product:"muse",email:"TestAgent"+suffix+"@gmail.com",method:"wechat",acceptedTerms:true,referralCode:child.referralCode};
    const buy=async (extra={},marker="")=>{
      const order=await call("/api/orders",{...checkout,requestId:randomUUID(),...extra},marker);
      assert.equal(order.status,201);
      const trace=await database.prepare("SELECT reason FROM agent_self_orders WHERE orderId=?").bind(order.data.id).first();
      const credit=await database.prepare("SELECT agentId,memberId FROM agent_order_attribution WHERE orderId=?").bind(order.data.id).first();
      assert.equal("selfReason" in order.data,false);
      return {trace,credit,...order.data};
    };
    const requestId=randomUUID();
    const own=await buy({requestId});
    assert.equal(own.trace.reason,"email");
    assert.equal(own.credit,null);
    assert.equal((await call("/api/orders",{...checkout,requestId})).data.id,own.id);
    const row=(await call("/api/admin/orders?q="+own.code,undefined,owner)).data.orders.find(o=>o.id===own.id);
    assert.equal(row.selfReason,"email");
    assert.equal(row.agentId,null);
    await database.prepare("UPDATE orders SET status='complete',paidAt=?,completedAt=? WHERE id=?").bind(Date.now(),Date.now(),own.id).run();
    assert.equal((await database.prepare("SELECT * FROM agent_order_commissions WHERE orderId=?").bind(own.id).first()),null);
    assert.equal((await call(settings,{id:parent.id,email:""},owner)).status,200);
    assert.equal((await buy()).credit.memberId,child.id);
    assert.equal((await call(settings,{id:child.id,email:"child@example.test"},owner)).status,200);
    const topup=await buy({product:"muse-token",planId:"10",inviteCode:"SAMPLE",email:"CHILD@example.test"});
    assert.equal(topup.credit,null);
    assert.equal(topup.trace.reason,"email");
    const other=await buy({email:"other@example.test"});
    assert.equal(other.credit.agentId,parent.id);
    assert.equal(other.trace,null);
    const approved=await database.prepare("SELECT p.email,a.referralCode FROM partner_applications p JOIN active_agent_links a ON a.id=p.memberId WHERE p.status='approved' AND p.removedAt IS NULL").first();
    assert.equal((await buy(approved)).trace.reason,"email");
    const key=randomUUID();
    const signed=(await call("/api/admin/agent-create",{name:"本人测试",password:key},owner)).data;
    const res=await mf.dispatchFetch("https://shop.example/api/agent/login",{method:"POST",headers:{Origin:"https://shop.example","Content-Type":"application/json"},
      body:JSON.stringify({code:signed.referralCode,password:key})});
    assert.equal(res.status,200);
    const cookies=res.headers.getSetCookie();
    const marker=cookies.find(c=>c.startsWith("agent_checkout=")).split(";")[0];
    const session=cookies.find(c=>c.startsWith("agent_session=")).split(";")[0];
    assert.ok(marker.split("=")[1]!==session.split("=")[1]);
    const same={referralCode:signed.referralCode,email:"alternate@example.test"};
    assert.equal((await buy(same,marker)).trace.reason,"session");
    assert.equal((await buy({},marker)).credit.memberId,child.id);
    assert.equal((await call("/api/agent/logout",{},session)).status,200);
    assert.equal((await buy(same,marker)).credit.agentId,signed.id);
    await database.prepare("DELETE FROM rate_limits").run();
  });
  await t.test("代理、合作伙伴和团队成员独立绑定手机号，短信认证不改变权限",async()=>{
    assert.equal((await call("/api/agent/login-mode")).data.sms,false);
    await mf.setOptions(options("",{AGENT_SMS_ENABLED:"true",ADMIN_SMS_URL:"https://sms.test/send",ADMIN_SMS_TOKEN:randomUUID()}));
    const database=await mf.getD1Database("DB");
    await database.prepare("DELETE FROM rate_limits").run();
    const {deriveAgentPassword}=await import("../worker/agent-ledger.ts");
    const access=async (path,data,cookie="",ip=90)=>{
      const response=await mf.dispatchFetch("https://shop.example/api/"+path,{
        method:data?"POST":"GET",headers:{"CF-Connecting-IP":"192.0.2."+ip,Origin:"https://shop.example","Content-Type":"application/json",Cookie:cookie},
        body:data?JSON.stringify(data):undefined});
      return {status:response.status,data:await response.json(),cookie:response.headers.get("set-cookie")?.split(";")[0]};
    };
    assert.equal((await access("agent/login-mode")).data.sms,true);
    assert.equal((await access("agent/phone-code",{})).status,401);
    const ids=[], sessions=[];
    for (const [index,role] of ["agent","partner","member"].entries()) {
      const id=randomUUID(), salt=randomUUID().replaceAll("-",""), password=randomUUID(), code=randomUUID().replaceAll("-","");
      ids.push(id);
      const phone="+1202555011"+index, ip=91+index;
      await database.prepare("INSERT INTO agents(id,name,referralCode,status,createdAt) VALUES(?,?,?,'active',?)").bind(id,role,code,Date.now()).run();
      await database.prepare("INSERT INTO agent_credentials VALUES(?,?,?,100000,?)").bind(id,salt,await deriveAgentPassword(password,salt),Date.now()).run();
      if(index===1)await database.prepare("INSERT INTO agent_partners VALUES(?,?)").bind(id,Date.now()).run();
      if(index===2)await database.prepare("INSERT INTO agent_team(memberId,partnerId) VALUES(?,?)").bind(id,ids[1]).run();
      const login=await access("agent/login",{code,password},"",ip);
      assert.equal(login.status,200);
      assert.equal((await access("agent/me",undefined,login.cookie,ip)).data.phoneBound,false);
      assert.equal((await access("agent/me",undefined,login.cookie,ip)).data.bindingRequired,true);
      for (const route of ["orders","prices","balance","team","withdrawals"]) {
        assert.equal((await access("agent/"+route,undefined,login.cookie,ip)).status,403);
      }
      assert.equal((await access("agent/withdrawals",{},login.cookie,ip)).status,403);
      const bind={expectedAgentId:id,phone};
      assert.equal((await access("agent/phone-code",bind,login.cookie,ip)).status,200);
      const otp=smsOutbox.get(phone);
      assert.ok(otp);
      const finish={...bind,password,code:otp};
      assert.equal((await access("agent/bind-phone",{...finish,password:"bad"},login.cookie,ip)).status,400);
      assert.equal((await access("agent/bind-phone",finish,login.cookie,ip)).status,200);
      assert.equal((await access("agent/phone-login",{phone,code:otp},"",ip)).status,401);
      assert.equal((await access("agent/login-code",{phone},"",ip)).status,200);
      const proof={phone,code:smsOutbox.get(phone)};
      const mobile=await access("agent/phone-login",proof,"",ip);
      assert.equal(mobile.status,200);
      sessions.push(mobile.cookie);
      const me=await access("agent/me",undefined,mobile.cookie,ip);
      assert.equal(me.data.bindingRequired,false);
      assert.equal(me.data.phoneBound,true);
      assert.equal((await access("agent/orders",undefined,login.cookie,ip)).status,200);
      assert.equal(me.data.smsEnabled,true);
      assert.ok(!JSON.stringify(me.data).includes(phone));
      assert.equal(me.data.role,role);
      assert.equal(me.data.id,id);
      assert.equal((await access("admin/orders",undefined,mobile.cookie,ip)).status,401);
      assert.equal((await access("agent/phone-login",proof,"",ip)).status,401);
      if(index===1){
        const other={expectedAgentId:id,phone:"+12025550110"};
        await access("agent/phone-code",other,mobile.cookie,ip);
        assert.equal((await access("agent/bind-phone",{...other,password,code:smsOutbox.get(other.phone)},mobile.cookie,ip)).status,409);
      }
    }
    const team=await access("agent/team",undefined,sessions[1]);
    assert.equal(team.data.members.find(m=>m.id===ids[2]).phoneBound,1);
    const admin=await access("admin/login",{password},"",95);
    const directory=await access("admin/agents",undefined,admin.cookie,95);
    assert.equal(directory.data.smsEnabled,true);
    assert.equal(directory.data.agents.find(m=>m.id===ids[0]).phoneBound,1);
    assert.equal(directory.data.members.find(m=>m.id===ids[2]).phoneBound,1);
    assert.ok(!JSON.stringify(directory.data).includes("phoneHash"));
    await database.prepare("UPDATE agents SET status='disabled' WHERE id=?").bind(ids[1]).run();
    assert.equal((await access("agent/me",undefined,sessions[2])).status,401);
    smsOutbox.clear();
    await access("agent/login-code",{phone:"+12025550112"});
    assert.equal(smsOutbox.size,0);
  });
  await t.test("阿里云短信只给两位已配置店主发码，另一个手机号无法登录",async()=>{
    const owners=["+861"+"3".repeat(10),"+861"+"5".repeat(10)];
    const hashes=owners.map(phone=>createHash("sha256").update("owner-sms:"+phone).digest("hex"));
    await mf.setOptions(options("",{ADMIN_LOGIN_MODE:"sms",ADMIN_PHONE_HASHES:hashes.join(","),
      ALIYUN_SMS_KEY_ID:randomUUID(),ALIYUN_SMS_KEY_SECRET:randomUUID(),ALIYUN_SMS_TEMPLATE:"test",ALIYUN_SMS_SIGN:"测试",
      AGENT_SMS_ENABLED:"true"}));
    const database=await mf.getD1Database("DB");
    await database.prepare("DELETE FROM rate_limits").run();
    smsOutbox.clear();
    const post=(path,data)=>mf.dispatchFetch("https://shop.example/api/admin/"+path,{
      method:"POST",headers:{"CF-Connecting-IP":"192.0.2.99",Origin:"https://shop.example","Content-Type":"application/json"},
      body:JSON.stringify(data)});
    assert.equal((await call("/api/agent/login-mode")).data.sms,true);
    await post("login-code",{phone:"1"+"8".repeat(10)});
    assert.equal(smsOutbox.size,0);
    for(const phone of owners){
      assert.equal((await post("login-code",{phone:phone.slice(3)})).status,200);
      assert.equal((await post("login",{phone,code:smsOutbox.get(phone)})).status,200);
    }
    assert.equal(smsOutbox.size,2);
  });
  await t.test("圣诞礼物按核款计数，取消和过期释放预留，迟到核款不能超发", async () => {
    const call = client({"CF-Connecting-IP":"192.0.2.182"});
    await mf.setOptions(options());
    const db = await mf.getD1Database("DB");
    await db.prepare("DELETE FROM rate_limits").run();
    const payload = {
      product: "gpt", planId: "vietnamPlus30", method: "wechat", paymentMode: "exact-cents",
      acceptedTerms: true, christmasGift: true, expectedUnitPriceCents: 6900,
    };
    const admin = (await call("/api/admin/login",{password})).cookie;
    const update = (id,action) => call("/api/admin/update",{id,action},admin);
    const catalog = async () => (await call("/api/catalog/custom")).data;
    const remaining = async () => (await catalog()).giftRemaining;
    const buy = (email, overrides = {}) => call("/api/orders", { ...payload, requestId: randomUUID(), email, ...overrides });
    assert.equal(await remaining(), 10);
    for (const invalid of [{quantity:2}, {planId:"philippinesTopup"}, {expectedUnitPriceCents:1}]) {
      assert.equal((await buy("invalid@example.com",invalid)).status, 400);
    }
    assert.equal((await buy("normal@example.com",{christmasGift:false})).status, 409);
    assert.equal(await remaining(), 10);
    const requestId = randomUUID();
    const first = await buy("first-gift@example.com",{requestId});
    assert.equal(first.status, 201, first.data.message);
    assert.equal(first.data.amountCents, 6900);
    assert.equal(first.data.feeCents, 0);
    assert.equal(first.data.christmasGift, true);
    assert.equal((await buy("FIRST-GIFT@example.com")).status, 409);
    assert.equal(await remaining(), 10);
    assert.equal((await call("/api/orders/report",first.data)).status,200);
    assert.equal(await remaining(), 10);
    assert.equal((await update(first.data.id,"cancel")).status,200);
    const late = await buy("first-gift@example.com");
    assert.equal(late.status,201);
    await db.prepare("UPDATE orders SET expiresAt=? WHERE id=?").bind(Date.now()-1,late.data.id).run();
    const next = await buy("first-gift@example.com");
    assert.equal(next.status,201);
    assert.equal((await update(late.data.id,"confirm")).status,409);
    assert.equal(await remaining(),10);
    assert.equal((await update(next.data.id,"confirm")).status,200);
    assert.equal((await update(next.data.id,"confirm")).status,409);
    assert.equal(await remaining(),9);
    const race = await Promise.all(Array.from({length:11},(_,i)=>buy("gift-"+i+"@example.com",{method:"alipay"})));
    assert.equal(race.filter(r=>r.status===201).length, 9);
    assert.equal(race.filter(r=>r.status===409 && r.data.message.includes("核款中")).length, 2);
    assert.equal(await remaining(),9);
    assert.equal((await catalog()).giftBusy,true);
    const pending = race.filter(r=>r.status===201);
    for (const r of pending) assert.equal((await update(r.data.id,"confirm")).status,200);
    const paid = await call("/api/admin/orders?status=christmas",undefined,admin);
    assert.equal(paid.data.summary.gifts,10);
    assert.equal(paid.data.count.total,10);
    assert.equal((await catalog()).giftBusy,false);
    assert.equal((await buy("sold@example.com")).status,409);
    assert.equal(await remaining(), 0);
    const retry = await buy("first-gift@example.com",{requestId});
    assert.equal(retry.data.id, first.data.id);
    assert.equal((await buy("first-gift@example.com",{requestId,christmasGift:false})).status, 409);
    const regular = await buy("regular@example.com",{christmasGift:false, expectedUnitPriceCents:9000});
    assert.equal(regular.data.amountCents, 9000);
    assert.equal(regular.data.christmasGift, undefined);
    await db.prepare("DELETE FROM rate_limits").run();
  });
  await t.test("扫码尾数并发分配、重试、跨渠道、超时缓冲和待核款占用", async () => {
    const db = await mf.getD1Database("DB");
    const make = (method = "alipay") => ({...input, quantity: 8, method, requestId: randomUUID(), paymentMode:"exact-cents", feeCents:99});
    const requests = Array.from({length:10}, () => make());
    const responses = await Promise.all(requests.map(r => call("/api/orders",r)));
    assert.deepEqual(responses.map(r=>r.status), Array(10).fill(201));
    const orders = responses.map(r=>r.data);
    assert.deepEqual(orders.map(o=>o.feeCents).sort(),[0,1,2,3,4,5,6,7,8,9]);
    const retry = (await call("/api/orders",requests[0])).data;
    assert.equal(retry.id,orders[0].id);
    assert.equal(retry.feeCents,orders[0].feeCents);
    assert.equal((await call("/api/orders",make())).status,409);
    assert.equal((await call("/api/orders",make("wechat"))).data.feeCents,1);
    const a = orders.find(o=>o.feeCents===1), b = orders.find(o=>o.feeCents===2);
    assert.equal((await db.prepare("SELECT amountCents FROM orders WHERE id=?").bind(a.id).first()).amountCents,a.amountCents+1);
    assert.equal((await call("/api/orders/report",{id:a.id,token:a.token})).data.status,"reported");
    await db.prepare("UPDATE orders SET createdAt=?,expiresAt=? WHERE id IN (?,?)").bind(Date.now()-20*60000,Date.now()-5*60000,a.id,b.id).run();
    assert.equal((await call("/api/orders",make())).status,409);
    await db.prepare("UPDATE orders SET createdAt=? WHERE id IN (?,?)").bind(Date.now()-31*60000,a.id,b.id).run();
    assert.equal((await call("/api/orders",make())).data.feeCents,2);
  });
});
