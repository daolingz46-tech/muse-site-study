import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createSign, createVerify, generateKeyPairSync, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

import {
  VIBE_PAY_DEFAULT_OUT_PRODUCT_ID,
  VIBE_PAY_DEFAULT_PRODUCT_KEY,
  VIBE_PAY_DEFAULT_PRODUCTS,
  VIBE_PAY_GPT_PLUS_OUT_PRODUCT_ID,
  buildAlipaySignString,
  extractAlipayResponseSource,
  formatAlipayTimestamp,
  isVibePayChargeReadyForAmount,
  parsePriceCents,
  signAlipayRsa2,
  verifyAlipayRsa2,
} from "../worker/vibepay.ts";

function createTestKeyPair() {
  return generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
}

function stripPemHeaders(pem) {
  return pem.replace(/-----BEGIN [A-Z0-9 ]+-----/g, "").replace(/-----END [A-Z0-9 ]+-----/g, "").replace(/\s+/g, "");
}

function signAlipayNode(rawNodeJson, privateKeyPem) {
  const signer = createSign("RSA-SHA256");
  signer.update(rawNodeJson, "utf8");
  signer.end();
  return signer.sign(privateKeyPem, "base64");
}

function verifyMerchantRequest(params, merchantPublicKeyPem) {
  const sign = params.get("sign") || "";
  const record = {};
  for (const [k, v] of params.entries()) {
    if (k !== "sign" && v !== "") record[k] = v;
  }
  const canonical = buildAlipaySignString(record);
  const verifier = createVerify("RSA-SHA256");
  verifier.update(canonical, "utf8");
  verifier.end();
  return verifier.verify(merchantPublicKeyPem, sign, "base64");
}

test("Vibe Pay 签名、验签与响应原文解析单元测试", async () => {
  assert.equal(formatAlipayTimestamp(Date.UTC(2026, 11, 25, 15, 30, 5)), "2026-12-25 23:30:05");
  assert.equal(parsePriceCents("90.00"), 9000);
  assert.equal(parsePriceCents("90"), 9000);
  assert.equal(parsePriceCents("0.09"), 9);
  assert.equal(parsePriceCents("90.5"), 9050);
  assert.equal(parsePriceCents("-1"), null);
  assert.equal(parsePriceCents("abc"), null);

  const pair = createTestKeyPair();
  const payload = buildAlipaySignString({
    version: "1.0",
    app_id: "2021000000000001",
    method: "alipay.aipay.nowpaydirect.charge.query",
    biz_content: JSON.stringify({ out_product_id: VIBE_PAY_DEFAULT_OUT_PRODUCT_ID }),
    empty: "",
    sign: "should-be-ignored",
  });
  assert.ok(!payload.includes("empty="));
  assert.ok(!payload.includes("sign="));
  assert.ok(payload.startsWith("app_id=2021000000000001&biz_content="));

  const sig = await signAlipayRsa2(payload, stripPemHeaders(pair.privateKey));
  assert.equal(await verifyAlipayRsa2(payload, sig, stripPemHeaders(pair.publicKey)), true);
  assert.equal(await verifyAlipayRsa2(payload + "x", sig, pair.publicKey), false);

  // Alipay escaped-slash compatibility (\/ vs /).
  const escapedNode = '{"code":"10000","msg":"Success","purchase_url":"https:\\/\\/render.alipay.com\\/p\\/s\\/demo","note":"contains {braces} and \\"quotes\\""}';
  const fullBody = `{"alipay_aipay_nowpaydirect_purchase_consult_response":${escapedNode},"sign":"dummy"}`;
  const extracted = extractAlipayResponseSource(fullBody, "alipay_aipay_nowpaydirect_purchase_consult_response");
  assert.equal(extracted, escapedNode);
  const unescapedSig = signAlipayNode(escapedNode.replaceAll("\\/", "/"), pair.privateKey);
  assert.equal(await verifyAlipayRsa2(extracted, unescapedSig, pair.publicKey), true);

  assert.equal(isVibePayChargeReadyForAmount({
    outProductId: VIBE_PAY_DEFAULT_OUT_PRODUCT_ID,
    capabilityStatus: "ENABLED",
    billingMode: "ONE_TIME",
    productName: "GPT Plus 成品号",
    chargingOptions: [{ skuId: "sku_1", displayName: "买断", price: "90.00", priceCents: 9000 }],
    managementUrl: null,
  }, 9000), true);

  assert.equal(isVibePayChargeReadyForAmount({
    outProductId: VIBE_PAY_DEFAULT_OUT_PRODUCT_ID,
    capabilityStatus: "ENABLED",
    billingMode: "ONE_TIME",
    productName: "GPT Plus 成品号",
    chargingOptions: [{ skuId: "sku_1", displayName: "买断", price: "90.00", priceCents: 9000 }],
    managementUrl: null,
  }, 9500), false);

  assert.equal(isVibePayChargeReadyForAmount({
    outProductId: VIBE_PAY_DEFAULT_OUT_PRODUCT_ID,
    capabilityStatus: "PENDING",
    billingMode: "ONE_TIME",
    productName: "GPT Plus 成品号",
    chargingOptions: [{ skuId: "sku_1", displayName: "买断", price: "90.00", priceCents: 9000 }],
    managementUrl: null,
  }, 9000), false);

  assert.equal(isVibePayChargeReadyForAmount({
    outProductId: VIBE_PAY_DEFAULT_OUT_PRODUCT_ID,
    capabilityStatus: "ENABLED",
    billingMode: "QUANTITY",
    productName: "次数包",
    chargingOptions: [{ skuId: "sku_1", displayName: "次数包", price: "90.00", priceCents: 9000 }],
    managementUrl: null,
  }, 9000), false);
});

test("Vibe Pay 买断模式接入 90 元 GPT Plus 成品号端到端流程", async t => {
  mkdirSync("temp/worker", { recursive: true });
  const build = spawnSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "deploy", "--dry-run", "--outdir", "temp/worker"], { encoding: "utf8" });
  assert.equal(build.status, 0, build.stderr);

  const merchantKeys = createTestKeyPair();
  const alipayKeys = createTestKeyPair();
  const adminPassword = randomUUID() + randomUUID();

  const apiTiers = [["api-basic",2600,4500],["api-pro",7800,6500],["api-max",12900,8500]];
  const apiIds = Object.fromEntries(apiTiers.map(([key])=>[key,"DIRECT_"+randomUUID().replaceAll("-","")]));
  const upgrades = [["upgrade-basic-pro",1990],["upgrade-basic-max",4990],["upgrade-pro-max",3000]];
  // Store checkout fixtures in creation order, including both Gemini tiers.
  const storeItems = [
    ["museOld", "muse", "museOld", 1200, "204459"],
    ["muse310", "muse", "muse310", 5500, "b6346a"],
    ["token:300亿 Token", "muse-token", "300", 3990, "888428"],
    ["token:30亿 Token", "muse-token", "30", 450, "3c5555"],
    ["token:10亿 Token", "muse-token", "10", 150, "63ee98"],
    ["gmailAccount", "gpt", "gmailAccount", 1580, "9d9f50"],
    ["mailCom", "gpt", "mailCom", 500, "253758"],
    ["philippinesTopup", "gpt", "philippinesTopup", 12800, "4fd2f5"],
    ["codexPhone", "gpt", "codexPhone", 590, "24f2ba"],
    ["geminiPro3mEarly", "gpt", "geminiPro3m", 4900, "6a9139"],
    ["geminiPro3mRegular", "gpt", "geminiPro3m", 12000, "a41925"],
  ];
  const chargePrices = new Map([
    ...storeItems.map(([key,,,cents]) => [VIBE_PAY_DEFAULT_PRODUCTS[key], (cents / 100).toFixed(2)]),
    ...upgrades.map(([key,cents])=>[VIBE_PAY_DEFAULT_PRODUCTS[key],(cents/100).toFixed(2)]),
    ...apiTiers.map(([key,cents])=>[apiIds[key],(cents/100).toFixed(2)]),
    ["DIRECT_87696cda28513a8cbf696ba5a6e983d3", "8.00"],
    ["DIRECT_9c684f954e963e718b41791096d973c9", "19.90"],
    ["DIRECT_a304dcd5739e30fe989ad582090fc3b9", "19.90"],
    ["DIRECT_15406e1a16b830caab3e9f7d03fb1c76", "49.90"],
    [VIBE_PAY_GPT_PLUS_OUT_PRODUCT_ID, "90.00"],
  ]);
  let tamperNextSignature = false;
  const invitations = new Map(), freeCodes = new Map();
  const dispatches=[];
  const uncertainMail = new Set();
  let gatewayCalls = 0;
  let paidBuyers = new Set();
  const seenConsults = [];
  let consultSeq = 0;

  function makeMf(extraBindings = {}) {
    return new Miniflare(convertV4MiniflareOptions({
      workers: [{
        name: "test-vibepay-store",
        durableObjects:{PARTNER_EVENTS:{className:"PartnerEvents",useSQLite:true}},
        modules: true,
        scriptPath: "temp/worker/index.js",
        compatibilityDate: "2026-10-01",
        d1Databases: { DB: "test-vibepay-orders" },
        bindings: {
          ADMIN_PASSWORD_HASH: createHash("sha256").update(adminPassword).digest("hex"),
          ...extraBindings,
        },
        outboundService: async request => {
          const url = new URL(request.url);
          if (url.hostname === "api.resend.com") {
            const mail = await request.json();
            if(mail.subject.includes("免费开通标准合伙人")) freeCodes.set(mail.to[0],mail.text.match(/[0-9]{8}/)?.[0]);
            dispatches.push({id:request.headers.get("Idempotency-Key"),time:Date.now(),subject:mail.subject});
            if (uncertainMail.has(request.headers.get("Idempotency-Key"))) return new Response(null,{status:503});
            const token = mail.text.match(/#activate=([a-f0-9-]+)/)?.[1];
            if (token) {
              if (mail.to[0] === "partner-max@example.com") return new Response(null,{status:503});
              invitations.set(mail.to[0],token);
            }
            return Response.json({ok:true});
          }
          assert.equal(url.hostname, "openapi.alipay.com");
          assert.equal(request.method, "POST");
          gatewayCalls++;
          const bodyText = await request.text();
          const params = new URLSearchParams(bodyText);
          assert.equal(params.get("app_id"), "2021006100000001");
          assert.equal(params.get("sign_type"), "RSA2");
          assert.equal(verifyMerchantRequest(params, merchantKeys.publicKey), true, "merchant RSA2 request signature must be valid");

          const method = params.get("method");
          const biz = JSON.parse(params.get("biz_content") || "{}");

          if (method === "alipay.aipay.nowpaydirect.charge.query") {
            const matchedPrice = chargePrices.get(biz.out_product_id);
            assert.ok(matchedPrice, `unexpected out_product_id: ${biz.out_product_id}`);
            const node = JSON.stringify({
              code: "10000",
              msg: "Success",
              capability_status: "ENABLED",
              product_name: biz.out_product_id === VIBE_PAY_DEFAULT_OUT_PRODUCT_ID ? "Muse AI · 新号 + 10亿 Token" : "GPT Plus 成品号 · 1 个月全程质保",
              billing_mode: "ONE_TIME",
              charging_options: [{
                sku_id: "sku_" + biz.out_product_id,
                display_name: "买断",
                price: matchedPrice,
              }],
            });
            const sign = signAlipayNode(node, alipayKeys.privateKey);
            return new Response(`{"alipay_aipay_nowpaydirect_charge_query_response":${node},"sign":"${sign}"}`, {
              headers: { "Content-Type": "application/json;charset=utf-8" },
            });
          }

          if (method === "alipay.aipay.nowpaydirect.purchase.consult") {
            assert.ok(chargePrices.has(biz.out_product_id));
            assert.ok(typeof biz.external_buyer_id === "string" && biz.external_buyer_id.startsWith("M"));
            if (biz.callback_url !== undefined) {
              assert.ok(biz.callback_url.length <= 128, `callback_url exceeds Alipay 128-char limit: ${biz.callback_url.length}`);
            }
            seenConsults.push(biz);
            const allowed = paidBuyers.has(biz.external_buyer_id);
            const matchedPrice = chargePrices.get(biz.out_product_id);
            const node = JSON.stringify(allowed ? {
              code: "10000",
              msg: "Success",
              decision: "ALLOW",
            } : {
              code: "10000",
              msg: "Success",
              decision: "PURCHASE_REQUIRED",
              capability_status: "ENABLED",
              charging_options: matchedPrice ? [{ sku_id: "sku_" + biz.out_product_id, display_name: "买断", price: matchedPrice }] : [],
              reason_code: "NO_VALID_ENTITLEMENT",
              purchase_url: `alipays://platformapi/startapp?appId=2021006180624128&buyer=${encodeURIComponent(biz.external_buyer_id)}&seq=${++consultSeq}`,
              purchase_qr_code: `https://mobilecodec.alipay.com/show.htm?code=mock_${encodeURIComponent(biz.external_buyer_id)}_${consultSeq}`,
            });
            const validSign = signAlipayNode(node, alipayKeys.privateKey);
            const sign = tamperNextSignature ? "A".repeat(validSign.length) : validSign;
            tamperNextSignature = false;
            return new Response(`{"alipay_aipay_nowpaydirect_purchase_consult_response":${node},"sign":"${sign}"}`, {
              headers: { "Content-Type": "application/json;charset=utf-8" },
            });
          }

          throw new Error(`unexpected Alipay method: ${method}`);
        },
      }],
    }));
  }

  async function migrate(mf) {
    const db = await mf.getD1Database("DB");
    const files = readdirSync("migrations").filter(name => name.endsWith(".sql")).sort();
    for (const file of files) {
      const sql = readFileSync(`migrations/${file}`, "utf8");
      for (const stmt of sql.split(/;\s*(?:\r?\n|$)/).map(s => s.trim()).filter(Boolean)) {
        await db.prepare(stmt).run();
      }
    }
    return db;
  }

  async function postJson(mf, path, payload, headers = {}) {
    return mf.dispatchFetch(`https://musetoken.store${path}`, {
      method: "POST",
      headers: {
        Origin: "https://musetoken.store",
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(payload),
    });
  }

  // 1) 未配置凭证时，安全回退到原有静态收款码流程
  {
    const mf = makeMf();
    t.after(() => mf.dispose());
    await migrate(mf);

    const statusRes = await mf.dispatchFetch("https://musetoken.store/api/vibe-pay/product");
    assert.equal(statusRes.status, 200);
    const status = await statusRes.json();
    assert.equal(status.configured, false);
    assert.equal(status.enabled, false);
    assert.equal(status.outProductId, VIBE_PAY_DEFAULT_OUT_PRODUCT_ID);
    assert.equal(status.productKey, VIBE_PAY_DEFAULT_PRODUCT_KEY);
    assert.equal(status.effectiveUnitPriceCents, 800);
    assert.equal(gatewayCalls, 0);

    const orderRes = await postJson(mf, "/api/orders", {
      product: "gpt",
      planId: "vietnamPlus30",
      expectedUnitPriceCents: 9000,
      email: "fallback@example.com",
      method: "alipay",
      acceptedTerms: true,
      requestId: randomUUID(),
      paymentMode: "exact-cents",
    });
    assert.equal(orderRes.status, 201);
    const order = await orderRes.json();
    assert.equal(order.vibePay, undefined);
    assert.equal(order.amountCents, 9000);
    assert.ok(order.feeCents >= 0 && order.feeCents <= 9);
    assert.equal(gatewayCalls, 0);
  }

  // 2) 配置凭证后的完整买断下单、并发免尾数、防伪造验签、自动核款、同邮箱复购隔离、价格变动保护与超时补核
  {
    const mf = makeMf({
      RESEND_API_KEY: randomUUID(),
      OWNER_NOTIFICATION_EMAIL: "shop@example.com",
      VIBE_PAY_PRODUCTS: JSON.stringify(apiIds),
      VIBE_PAY_APP_ID: "2021006100000001",
      VIBE_PAY_PRIVATE_KEY: stripPemHeaders(merchantKeys.privateKey),
      VIBE_PAY_ALIPAY_PUBLIC_KEY: stripPemHeaders(alipayKeys.publicKey),
    });
    t.after(() => mf.dispose());
    const db = await migrate(mf);

    const statusRes = await mf.dispatchFetch("https://musetoken.store/api/vibe-pay/product");
    assert.equal(statusRes.status, 200);
    const status = await statusRes.json();
    assert.equal(status.configured, true);
    assert.equal(status.enabled, true);
    assert.equal(status.products["partner-basic"], undefined);
    assert.equal(status.products["partner-basic-gift"], undefined);
    assert.equal(status.products.museWarranty.enabled, true);
    assert.equal(status.products.museWarranty.priceCents, 800);
    assert.equal(status.products.museWarranty.outProductId, "DIRECT_87696cda28513a8cbf696ba5a6e983d3");
    for (const [key, expected] of [["partner-pro", 1990], ["partner-max", 4990], ...upgrades]) {
      const entry = status.products[key];
      assert.equal(entry.enabled, true);
      assert.equal(entry.effectiveUnitPriceCents, expected);
      assert.equal(entry.priceCents, expected);
    }
    assert.equal(status.products.vietnamPlus30.enabled, true);
    assert.equal(status.products.vietnamPlus30.priceCents, 9000);

    await t.test("单件订单使用对应商品 ID，Gemini 两档隔离，其他价格回退", async () => {
      await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt,costCents) VALUES(?,?,?,?,?,?,?)")
        .bind("test-token30", "owner:token:30亿 Token", "test-token30", "test-token30", "test-token30", Date.now(), 100).run();
      const buy = (product, planId, expectedUnitPriceCents) => postJson(mf, "/api/orders", {
        product, planId, expectedUnitPriceCents, email: planId + "@example.com", inviteCode: "TEST-INVITE",
        method: "alipay", acceptedTerms: true, requestId: randomUUID(), paymentMode: "exact-cents",
      });
      for (const [key, product, planId, cents, suffix] of storeItems) {
        const entry = status.products[key];
        assert.match(entry.outProductId, new RegExp("^DIRECT_[0-9a-f]{26}" + suffix + "$"));
        assert.equal(entry.enabled, true, key);
        assert.equal(entry.priceCents, cents, key);
        if (key === "geminiPro3mRegular") {
          await db.prepare("INSERT INTO product_price_overrides(productKey,priceCents,updatedAt) VALUES('geminiPro3m',12000,?)").bind(Date.now()).run();
        }
        const res = await buy(product, planId, cents);
        assert.equal(res.status, 201, key);
        const order = await res.json();
        assert.equal(order.amountCents, cents, key);
        assert.equal(order.vibePay?.outProductId, entry.outProductId, key);
        assert.equal(seenConsults.at(-1).out_product_id, entry.outProductId, key);
      }
      await db.prepare("UPDATE product_price_overrides SET priceCents=9900 WHERE productKey='geminiPro3m'").run();
      const before = seenConsults.length;
      const fallback = await buy("gpt", "geminiPro3m", 9900);
      assert.equal(fallback.status, 201);
      assert.equal((await fallback.json()).vibePay, undefined);
      assert.equal(seenConsults.length, before);
      await db.prepare("DELETE FROM product_price_overrides WHERE productKey='geminiPro3m'").run();
      for (const [key, product, storeCents, gatewayPrice] of [
        ["museOld", "muse", 1800, "12.00"],
        ["mailCom", "gpt", 500, "1.90"],
        ["codexPhone", "gpt", 590, "7.90"],
      ]) {
        const id = VIBE_PAY_DEFAULT_PRODUCTS[key];
        const original = chargePrices.get(id);
        chargePrices.set(id, gatewayPrice);
        await db.prepare("INSERT INTO product_price_overrides(productKey,priceCents,updatedAt) VALUES(?,?,?)")
          .bind(key, storeCents, Date.now()).run();
        const mismatch = await buy(product, key, storeCents);
        assert.equal(mismatch.status, 201, key);
        const order = await mismatch.json();
        assert.equal(order.vibePay, undefined, key);
        assert.equal(order.amountCents, storeCents, key);
        assert.equal(order.qrImageUrl, "/api/payment-qr/alipay", key);
        chargePrices.set(id, original);
        await db.prepare("DELETE FROM product_price_overrides WHERE productKey=?").bind(key).run();
      }
      await db.prepare("DELETE FROM rate_limits").run();
    });

    // 8 元 Muse 新号（museWarranty）支持 Vibe Pay 自动免尾数核款
    const museRes = await postJson(mf, "/api/orders", {
      product: "muse",
      planId: "warranty",
      expectedUnitPriceCents: 800,
      email: "muse-buyer@example.com",
      method: "alipay",
      acceptedTerms: true,
      requestId: randomUUID(),
      paymentMode: "exact-cents",
    });
    assert.equal(museRes.status, 201);
    const museOrder = await museRes.json();
    assert.equal(museOrder.amountCents, 800);
    assert.equal(museOrder.feeCents, 0);
    assert.equal(museOrder.vibePay.outProductId, VIBE_PAY_DEFAULT_OUT_PRODUCT_ID);
    assert.equal(museOrder.vibePay.decision, "PURCHASE_REQUIRED");

    // A locally stocked product is delivered after Vibe Pay confirms payment.
    await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt,costCents) VALUES(?,?,?,?,?,?,?)")
      .bind("vibepay-muse-stock", "muse-7day", "vibepay-muse-card", "vibepay-muse-hash", "vibepay-muse-batch", Date.now(), 100).run();
    paidBuyers.add(museOrder.id);
    const museConfirmed = await postJson(mf, "/api/orders/lookup", {
      id: museOrder.id,
      token: museOrder.token,
      forceVerify: true,
    });
    assert.equal(museConfirmed.status, 200);
    async function waitForMail(order, expected = "sent") {
      const deadline = Date.now() + 3000;
      do {
        const task = await db.prepare("SELECT state FROM supplier_fulfillment WHERE orderId=?").bind(order.id).first();
        if (task?.state === expected) return;
        await new Promise(resolve => setTimeout(resolve, 15));
      } while (Date.now() < deadline);
      assert.fail("Expected local fulfillment state " + expected);
    }
    await waitForMail(museOrder);
    const museDelivered = await postJson(mf, "/api/orders/lookup", {
      id: museOrder.id,
      token: museOrder.token,
      forceVerify: true,
    });
    const museDeliveredData = await museDelivered.json();
    assert.equal(museDeliveredData.status, "complete");
    assert.equal((await db.prepare("SELECT state FROM supplier_fulfillment WHERE orderId=?").bind(museOrder.id).first()).state, "sent");
    assert.ok(dispatches.some(item => item.id === `supplier-delivery:${museOrder.id}`));

    // 创建第 1 笔 90 元 GPT Plus 成品号订单
    const reqId1 = randomUUID();
    const createRes1 = await postJson(mf, "/api/orders", {
      product: "gpt",
      planId: "vietnamPlus30",
      expectedUnitPriceCents: 9000,
      email: "buyer@example.com",
      method: "alipay",
      acceptedTerms: true,
      requestId: reqId1,
      paymentMode: "exact-cents",
    });
    assert.equal(createRes1.status, 201);
    const order1 = await createRes1.json();
    assert.equal(order1.amountCents, 9000);
    assert.equal(order1.feeCents, 0);
    assert.equal(order1.status, "pending");
    assert.equal(order1.vibePay.outProductId, VIBE_PAY_GPT_PLUS_OUT_PRODUCT_ID);
    assert.equal(order1.vibePay.decision, "PURCHASE_REQUIRED");
    assert.ok(order1.vibePay.purchaseUrl.includes(order1.id));
    assert.ok(order1.vibePay.purchaseQrCode.includes(order1.id));

    // GPT Plus stock at this price represents a half-price qualification
    // account. It must stay manual until the matching top-up card is paired.
    await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt,costCents) VALUES(?,?,?,?,?,?,?)")
      .bind("vibepay-plus-qualification", "gpt:G82369242", "vibepay-plus-qualification-card", "vibepay-plus-qualification-hash", "vibepay-plus-batch", Date.now(), 8900).run();

    const firstConsult = seenConsults.at(-1);
    assert.equal(firstConsult.external_buyer_id, order1.id);
    assert.ok(firstConsult.callback_url.startsWith("https://musetoken.store/#o="));
    assert.ok(firstConsult.callback_url.length <= 128);

    // 幂等重复下单不重新生成或改变 Vibe Pay 记录
    const replayRes = await postJson(mf, "/api/orders", {
      product: "gpt",
      planId: "vietnamPlus30",
      expectedUnitPriceCents: 9000,
      email: "buyer@example.com",
      method: "alipay",
      acceptedTerms: true,
      requestId: reqId1,
      paymentMode: "exact-cents",
    });
    assert.equal(replayRes.status, 200);
    const replayed = await replayRes.json();
    assert.equal(replayed.id, order1.id);
    assert.equal(replayed.vibePay.purchaseUrl, order1.vibePay.purchaseUrl);

    // 同一邮箱再次购买第 2 笔，必须分配独立 externalBuyerId 且不触发尾数冲突
    const createRes2 = await postJson(mf, "/api/orders", {
      product: "gpt",
      planId: "vietnamPlus30",
      expectedUnitPriceCents: 9000,
      email: "buyer@example.com",
      method: "alipay",
      acceptedTerms: true,
      requestId: randomUUID(),
      paymentMode: "exact-cents",
    });
    assert.equal(createRes2.status, 201);
    const order2 = await createRes2.json();
    assert.notEqual(order2.id, order1.id);
    assert.equal(order2.amountCents, 9000);
    assert.equal(order2.feeCents, 0);
    assert.equal(order2.vibePay.decision, "PURCHASE_REQUIRED");

    // 购买数量 > 1 或微信支付不走买断模式
    const qty2Res = await postJson(mf, "/api/orders", {
      product: "gpt",
      planId: "vietnamPlus30",
      expectedUnitPriceCents: 9000,
      email: "buyer@example.com",
      method: "alipay",
      quantity: 2,
      acceptedTerms: true,
      requestId: randomUUID(),
      paymentMode: "exact-cents",
    });
    assert.equal(qty2Res.status, 201);
    const qty2Order = await qty2Res.json();
    assert.equal(qty2Order.vibePay, undefined);

    const wechatRes = await postJson(mf, "/api/orders", {
      product: "gpt",
      planId: "vietnamPlus30",
      expectedUnitPriceCents: 9000,
      email: "buyer@example.com",
      method: "wechat",
      acceptedTerms: true,
      requestId: randomUUID(),
      paymentMode: "exact-cents",
    });
    assert.equal(wechatRes.status, 201);
    const wechatOrder = await wechatRes.json();
    assert.equal(wechatOrder.vibePay, undefined);

    // 买家完成第 1 笔支付，但模拟支付宝响应被篡改签名 -> 必须拒绝放行
    paidBuyers.add(order1.id);
    tamperNextSignature = true;
    const tamperedLookup = await postJson(mf, "/api/orders/lookup", {
      id: order1.id,
      token: order1.token,
      forceVerify: true,
    });
    assert.equal(tamperedLookup.status, 200);
    const afterTamper = await tamperedLookup.json();
    assert.equal(afterTamper.status, "pending");
    assert.equal(afterTamper.vibePay.checkFailed, true);

    const checksBeforeReview = seenConsults.length;
    const review = await postJson(mf, "/api/orders/report", {
      id:order1.id, token:order1.token, requestReview:true,
    });
    assert.equal((await review.json()).status, "reported");
    assert.equal(seenConsults.length, checksBeforeReview);
    assert.equal((await db.prepare("SELECT paidAt FROM orders WHERE id=?").bind(order1.id).first()).paidAt,null);
    // 合法签名返回 decision=ALLOW -> 自动确认收款进入 processing
    const confirmedLookup = await postJson(mf, "/api/orders/lookup", {
      id: order1.id,
      token: order1.token,
      forceVerify: true,
    });
    assert.equal(confirmedLookup.status, 200);
    assert.equal(confirmedLookup.headers.get("cache-control"), "private, no-store");
    const confirmed = await confirmedLookup.json();
    assert.equal(confirmed.status, "processing");
    assert.equal(confirmed.deliveryText, undefined);
    assert.equal(confirmed.vibePay.decision, "ALLOW");
    assert.equal(confirmed.vibePay.checkFailed, undefined);
    assert.equal((await db.prepare("SELECT orderId FROM inventory_cards WHERE id=?").bind("vibepay-plus-qualification").first()).orderId, null);
    assert.equal(await db.prepare("SELECT orderId FROM supplier_fulfillment WHERE orderId=?").bind(order1.id).first(), null);
    assert.ok(typeof confirmed.vibePay.confirmedAt === "number");

    const dbOrder1 = await db.prepare("SELECT status, paidAt, reference FROM orders WHERE id=?").bind(order1.id).first();
    assert.equal(dbOrder1.status, "processing");
    assert.ok(dbOrder1.paidAt > 0);
    assert.equal(dbOrder1.reference, `vibepay:${order1.id}`);

    // 再次查询和提交 report 均保持幂等，审计日志仅记一次
    await postJson(mf, "/api/orders/lookup", { id: order1.id, token: order1.token, forceVerify: true });
    await postJson(mf, "/api/orders/report", { id: order1.id, token: order1.token });
    const auditCount = await db.prepare("SELECT COUNT(*) AS n FROM audit WHERE orderId=? AND action='vibe_pay_confirm'").bind(order1.id).first();
    assert.equal(auditCount.n, 1);

    // 发货完成后，合法口令查询会同时返回已发送邮件的完整卡密文本（一份邮件 + 一份页面弹窗）
    const sampleCred = "账号：demo@example.com\n密码：demo-pass\n接码：https://example.com/otp";
    await db.prepare("INSERT INTO delivery_history(id,orderId,text,state,createdAt) VALUES(?,?,?,'sent',?)").bind(randomUUID(), order1.id, sampleCred, Date.now()).run();
    await db.prepare("UPDATE orders SET status='complete', completedAt=?, delivery=? WHERE id=?").bind(Date.now(), JSON.stringify({ method: "email", sentAt: Date.now() }), order1.id).run();
    const deliveredRes = await postJson(mf, "/api/orders/lookup", { id: order1.id, token: order1.token });
    assert.equal(deliveredRes.status, 200);
    assert.equal((await deliveredRes.json()).deliveryText, sampleCred);
    const wrongTokenRes = await postJson(mf, "/api/orders/lookup", { id: order1.id, token: order2.token });
    assert.equal(wrongTokenRes.status, 404);

    // 同邮箱的第 2 笔订单仍处于未支付，不会被第 1 笔误放行；且轮询时二维码与收银台链接保持固定不跳变
    const order2Lookup = await postJson(mf, "/api/orders/lookup", {
      id: order2.id,
      token: order2.token,
      forceVerify: true,
    });
    const order2Polled = await order2Lookup.json();
    assert.equal(order2Polled.status, "pending");
    assert.equal(order2Polled.vibePay.purchaseUrl, order2.vibePay.purchaseUrl);
    assert.equal(order2Polled.vibePay.purchaseQrCode, order2.vibePay.purchaseQrCode);

    // 超时后用户仍完成了支付，店主后台核验可安全补核收款
    await db.prepare("UPDATE orders SET status='expired', expiresAt=? WHERE id=?").bind(Date.now() - 1000, order2.id).run();
    paidBuyers.add(order2.id);

    const loginRes = await postJson(mf, "/api/admin/login", { password: adminPassword });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get("set-cookie").split(";")[0];

    const adminProductCheck = await postJson(mf, "/api/admin/vibe-pay/check", {}, { Cookie: cookie });
    assert.equal(adminProductCheck.status, 200);
    const productReport = await adminProductCheck.json();
    assert.equal(productReport.ok, true);
    assert.equal(productReport.enabled, true);

    const adminOrderCheck = await postJson(mf, "/api/admin/vibe-pay/check", { orderId: order2.id }, { Cookie: cookie });
    assert.equal(adminOrderCheck.status, 200);
    const orderReport = await adminOrderCheck.json();
    assert.equal(orderReport.confirmed, true);
    assert.equal(orderReport.status, "processing");

    await db.prepare("INSERT INTO product_promotions(productKey,label,endsAt,priceCents) VALUES('vietnamPlus30','优惠',?,8500)").bind(Date.now()+60000).run();
    const discounted = await (await mf.dispatchFetch("https://musetoken.store/api/vibe-pay/product")).json();
    assert.equal(discounted.products.vietnamPlus30.enabled,false);
    const promoOrder = await postJson(mf,"/api/orders",{
      product:"gpt",planId:"vietnamPlus30",expectedUnitPriceCents:8500,email:"promo@example.com",
      method:"alipay",acceptedTerms:true,requestId:randomUUID(),paymentMode:"exact-cents",
    });
    const promoData=await promoOrder.json();
    assert.equal(promoData.amountCents,8500);
    assert.equal(promoData.vibePay,undefined);
    await db.prepare("DELETE FROM product_promotions WHERE productKey='vietnamPlus30'").run();

    // 店主调价后（95 元 ≠ 90 元），自动停用 GPT Plus 的 Vibe Pay 并回退到普通扫码，防止错价收款（Muse 8 元不受影响）
    await db.prepare("INSERT INTO product_price_overrides(productKey,priceCents,updatedAt) VALUES('vietnamPlus30',9500,?)").bind(Date.now()).run();
    const mismatchStatus = await (await mf.dispatchFetch("https://musetoken.store/api/vibe-pay/product")).json();
    assert.equal(mismatchStatus.configured, true);
    assert.equal(mismatchStatus.products.vietnamPlus30.enabled, false);
    assert.equal(mismatchStatus.products.vietnamPlus30.effectiveUnitPriceCents, 9500);
    assert.equal(mismatchStatus.products.museWarranty.enabled, true);

    const fallbackAfterPriceChange = await postJson(mf, "/api/orders", {
      product: "gpt",
      planId: "vietnamPlus30",
      expectedUnitPriceCents: 9500,
      email: "price-change@example.com",
      method: "alipay",
      acceptedTerms: true,
      requestId: randomUUID(),
      paymentMode: "exact-cents",
    });
    assert.equal(fallbackAfterPriceChange.status, 201);
    const fallbackOrder = await fallbackAfterPriceChange.json();
    assert.equal(fallbackOrder.vibePay, undefined);
    assert.equal(fallbackOrder.amountCents, 9500);

    await db.prepare("DELETE FROM rate_limits").run();
    await db.prepare("UPDATE product_supply SET fixedCost=1,unitCents=900 WHERE productKey='museWarranty'").run();
    const preview = await mf.dispatchFetch("https://musetoken.store/api/partner-earnings");
    assert.equal(preview.status,405); // Unhandled GET routes are rejected by the POST-only fallback.
    assert.doesNotMatch(await preview.text(),/shares|priceCents|costCents/);

    const liveUrl="https://musetoken.store/api/admin/partner-events";
    const connect=(Cookie,Origin="https://musetoken.store")=>mf.dispatchFetch(liveUrl,{headers:{Origin,Upgrade:"websocket",Cookie}});
    assert.equal((await connect("")).status,401);
    assert.equal((await connect(cookie,"https://example.com")).status,403);
    const stream=await connect(cookie);
    assert.equal(stream.status,101);
    const notifications=[];
    stream.webSocket.accept();
    stream.webSocket.addEventListener("message",event=>notifications.push({kind:event.data,time:Date.now()}));
    async function checkNotice(kind,start) {
      const deadline=start+1000;
      while(!notifications.some(n=>n.kind===kind && n.time>=start) && Date.now()<deadline)
        await new Promise(resolve=>setTimeout(resolve,10));
      const received=notifications.find(n=>n.kind===kind && n.time>=start);
      assert.ok(received && received.time<deadline,"Missing or late "+kind);
      console.log(kind+" alert "+(received.time-start)+"ms");
    }
    async function checkMail(id,start){
      const deadline=start+1000;
      while(!dispatches.some(item=>item.id===id) && Date.now()<deadline)
        await new Promise(resolve=>setTimeout(resolve,10));
      const sent=dispatches.filter(item=>item.id===id);
      assert.equal(sent.length,1);
      assert.ok(sent[0].time>=start && sent[0].time<deadline);
      assert.doesNotMatch(sent[0].subject,/待发货/);
      console.log("mail dispatch "+(sent[0].time-start)+"ms");
    }
    const reserve = input=>postJson(mf,"/api/partner-reservations",input);
    const reservation = {applicant:"小林",channel:"独立网站",intro:"测试店铺",email:"reserve@example.com",planId:"api-basic"};
    assert.equal((await reserve({...reservation,planId:"partner-basic"})).status,400);
    assert.equal((await reserve({...reservation,email:"invalid"})).status,400);
    const count=(await db.prepare("SELECT COUNT(*) n FROM orders").first()).n;
    const reservedAt=Date.now();
    const requests=await Promise.all([reserve(reservation),reserve(reservation)]);
    assert.ok(requests.every(r=>r.status===200));
    await checkNotice("reservation",reservedAt);
    assert.equal(notifications.filter(n=>n.kind==="reservation").length,1);
    const pending=await db.prepare("SELECT intro FROM partner_applications WHERE email=? AND kind='api' AND status='pending'").bind(reservation.email).all();
    assert.equal(pending.results.length,1);
    assert.match(pending.results[0].intro,/预约 · 标准 API 合伙人/);
    assert.equal((await db.prepare("SELECT COUNT(*) n FROM orders").first()).n,count);
    const partnerOrder = (planId, expectedUnitPriceCents) => ({
      product:"partner", method:"alipay", planId, expectedUnitPriceCents,
      applicant:"小林",channel:"社群",intro:"数码分享",
      email:planId+"@example.com", requestId:randomUUID(),
    });
    const agents = new Map();
    const sample = partnerOrder("partner-pro",1990);
    const freeSignup = async (email, source) => {
      const data={applicant:"示例",channel:"社群",intro:"示例渠道",email,planId:"partner-basic",action:"free-partner",source};
      const access=body=>postJson(mf,"/api/agent/access",{...data,...body});
      const before=await db.prepare("SELECT COUNT(*) AS n FROM orders").first();
      const consulted = seenConsults.length;
      assert.equal((await access({planId:"partner-max",send:true})).status,400);
      assert.equal((await access({send:true})).status,200);
      const code=freeCodes.get(email);
      assert.ok(code);
      assert.equal((await access({code:"bad"})).status,400);
      assert.equal(await db.prepare("SELECT 1 FROM agent_email WHERE email=?").bind(email).first(),null);
      const activation=await access({code});
      assert.equal(activation.status,200);
      assert.equal((await access({code})).status,400);
      assert.deepEqual(await db.prepare("SELECT COUNT(*) AS n FROM orders").first(),before);
      assert.equal(seenConsults.length,consulted);
      const headers={Cookie:activation.headers.get("Set-Cookie").split(";")[0]};
      const me=await (await mf.dispatchFetch("https://musetoken.store/api/agent/me",{headers})).json();
      assert.deepEqual(me.membership,{tier:"partner-basic",rateBps:2000});
      return {id:me.id,headers};
    };
    for (const price of [0,490,1990]) {
      assert.equal((await postJson(mf,"/api/orders",{...partnerOrder("partner-basic",price),partnerGift:price===490})).status,400);
    }
    agents.set("partner-basic",await freeSignup("partner-basic@example.com","christmas"));
    const firstFree = agents.get("partner-basic");
    const audit = id => db.prepare("SELECT productKey,amountCents,rateBps FROM agent_audit WHERE agentId=? AND action='membership_free'").bind(id).first();
    assert.deepEqual(await audit(firstFree.id), {productKey:"partner-basic-gift",amountCents:0,rateBps:2000});
    const duplicate = {applicant:"另一个称呼",channel:"社群",intro:"示例",email:"PARTNER-BASIC@example.com",
      planId:"partner-basic", action:"free-partner"};
    assert.equal((await postJson(mf,"/api/agent/access",{...duplicate,send:true})).status,200);
    assert.equal((await postJson(mf,"/api/agent/access",{...duplicate,code:freeCodes.get("partner-basic@example.com")})).status,409);
    assert.deepEqual(await db.prepare("SELECT COUNT(*) AS n FROM paid_partners WHERE orderId IS NULL").first(),{n:1});
    assert.equal((await postJson(mf,"/api/orders",{...sample,expectedUnitPriceCents:990})).status,400);
    const basicProduct = status.products["partner-pro"].outProductId;
    chargePrices.set(basicProduct,"9.90");
    assert.equal((await postJson(mf,"/api/orders",sample)).status,503);
    chargePrices.set(basicProduct,"19.90");
    for (const invalid of [{method:"wechat"}, {quantity:2}, {expectedUnitPriceCents:1}, {planId:"bad"},
      {applicant:" "},{intro:""},{channel:"独立网站"},{intro:"a".repeat(121)}]) {
      assert.equal((await postJson(mf,"/api/orders",{...sample,...invalid})).status,400);
    }
    tamperNextSignature = true;
    assert.equal((await postJson(mf,"/api/orders",sample)).status,503);
    for (const [tier, cents, rate] of [["partner-pro",1990,4000],["partner-max",4990,6500]]) {
      const payload = partnerOrder(tier,cents);
      const createdAt=Date.now();
      const created = await postJson(mf,"/api/orders",payload);
      const order = await created.json();
      assert.equal(created.status,201,order.message);
      assert.equal(order.planId,tier);
      await checkNotice("created",createdAt);
      assert.equal(seenConsults.at(-1).callback_url,
        "https://musetoken.store/partner/#o="+order.id+"&tb="+Buffer.from(order.token,"hex").toString("base64url"));
      assert.equal((await postJson(mf,"/api/orders",{...payload,intro:"新内容"})).status,409);
      assert.equal(order.vibePay.outProductId,status.products[tier].outProductId);
      assert.equal(order.amountCents,cents);
      assert.equal(order.feeCents,0);
      assert.equal((await (await postJson(mf,"/api/orders",payload)).json()).id,order.id);
      assert.equal((await postJson(mf,"/api/orders",partnerOrder(tier,cents))).status,409);
      const lookup = async () => (await postJson(mf,"/api/orders/lookup",{id:order.id,token:order.token,forceVerify:true})).json();
      assert.equal((await lookup()).status,"pending");
      paidBuyers.add(order.id);
      tamperNextSignature = true;
      assert.equal((await lookup()).status,"pending");
      const activatedAt=Date.now();
      await Promise.all([lookup(),lookup()]);
      assert.equal((await lookup()).status,"complete");
      await checkNotice("activated",activatedAt);
      await checkMail("partner-invite:"+order.id,activatedAt);
      await checkMail(order.id+":reported",activatedAt);
      assert.equal((await postJson(mf,"/api/orders",partnerOrder(tier,cents))).status,409);
      const member = await db.prepare(`SELECT p.tier,p.rateBps,a.referralCode,a.isPartner,e.email
        FROM paid_partners p JOIN active_agent_links a ON a.id=p.agentId JOIN agent_email e ON e.agentId=a.id
        WHERE p.orderId=?`).bind(order.id).first();
      assert.equal(member.tier,tier);
      assert.equal(member.isPartner,1);
      assert.equal(member.rateBps,rate);
      assert.equal(member.email,payload.email);
      let profile;
      for(let i=0;i<80;i++){
        profile = await db.prepare("SELECT applicant,channel,intro,status,mailState FROM partner_applications WHERE email=?").bind(payload.email).first();
        if(profile?.mailState!=="sending") break;
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      assert.equal(profile.applicant,payload.applicant);
      assert.equal(profile.channel,payload.channel);
      assert.equal(profile.intro,payload.intro);
      assert.equal(profile.status,"approved");
      assert.equal(await db.prepare("SELECT 1 FROM partner_checkout_profiles WHERE orderId=?").bind(order.id).first(),null);
      if(tier==="partner-max"){
        const app = await db.prepare("SELECT mailState,credentialSalt IS NOT NULL AS resend FROM partner_applications WHERE email=?").bind(payload.email).first();
        assert.equal(app.mailState,"failed");
        assert.equal(app.resend,1);
      } else {
        const token = invitations.get(payload.email);
        assert.ok(token);
        const login = await postJson(mf,"/api/agent/access",{action:"activate",token});
        assert.equal(login.status,200);
        const me = await (await mf.dispatchFetch("https://musetoken.store/api/agent/me",{
          headers:{Cookie:login.headers.get("Set-Cookie").split(";")[0]},
        })).json();
        agents.set(tier,{id:me.id,headers:{Cookie:login.headers.get("Set-Cookie").split(";")[0]}});
        assert.equal(me.role,"partner");
        assert.deepEqual(me.membership,{tier,rateBps:rate});
        assert.equal((await postJson(mf,"/api/agent/access",{action:"activate",token})).status,400);
      }
      await db.prepare("UPDATE product_supply SET unitCents=300,fixedCost=1 WHERE productKey='museWarranty'").run();
      const referred = await postJson(mf,"/api/orders",{product:"muse",planId:"warranty",expectedUnitPriceCents:800,
        method:"alipay",requestId:randomUUID(),acceptedTerms:true,email:"buyer@example.com",referralCode:member.referralCode});
      const sale = await referred.json();
      assert.equal(referred.status,201,sale.message);
      await db.prepare("UPDATE product_supply SET unitCents=0 WHERE productKey='museWarranty'").run();
      assert.deepEqual(await db.prepare("SELECT costCents,source FROM order_procurement_cost WHERE orderId=?").bind(sale.id).first(),
        {costCents:300,source:"fixed"});
      const earned = await db.prepare("SELECT commissionCents FROM agent_order_commissions WHERE orderId=?").bind(sale.id).first();
      assert.equal(earned.commissionCents,500*rate/10000);
    }
    await db.prepare("DELETE FROM rate_limits").run();
    for (const [tier,cents,rate] of apiTiers) {
      const payload={...partnerOrder(tier,cents),channel:"独立网站",intro:"示例店铺",email:"partner-"+tier.slice(4)+"@example.com"};
      assert.equal((await postJson(mf,"/api/orders",{...payload,channel:"社群"})).status,400);
      const result=await postJson(mf,"/api/orders",payload);
      assert.equal(result.status,201);
      const order=await result.json();
      assert.equal(order.vibePay.outProductId,apiIds[tier]);
      const lookup=async ()=>(await postJson(mf,"/api/orders/lookup",{id:order.id,token:order.token,forceVerify:true})).json();
      assert.equal((await lookup()).status,"pending");
      paidBuyers.add(order.id);
      const activatedAt=Date.now();
      await Promise.all([lookup(),lookup()]);
      assert.equal((await lookup()).status,"complete");
      await checkNotice("onboarding",activatedAt);
      assert.ok(!dispatches.some(item=>item.id==="partner-invite:"+order.id));
      await checkMail(order.id+":reported",activatedAt);
      assert.equal((await postJson(mf,"/api/orders",{...payload,requestId:randomUUID()})).status,409);
      const apiRow=await db.prepare(`SELECT a.tier,a.rateBps,p.kind,p.status,p.channel FROM api_membership_orders a
        JOIN partner_applications p ON a.applicationId=p.id WHERE orderId=?`).bind(order.id).first();
      assert.deepEqual(apiRow,{tier,rateBps:rate,kind:"api",status:"pending",channel:"独立网站"});
    }
    await db.prepare("DELETE FROM rate_limits").run();
    const basic = agents.get("partner-basic"), pro = agents.get("partner-pro");
    for(const {headers} of agents.values()){
      const get=async endpoint=>(await mf.dispatchFetch("https://musetoken.store/api/agent/"+endpoint,{headers})).json();
      const previews=(await get("estimates?stock=1")).items;
      assert.ok(previews.length && previews.every(item=>Object.keys(item).sort().join(",")==="productKey,stockStatus"));
      const prices=(await get("prices")).items;
      assert.ok(prices.length && prices.every(item=>item.rateBps && item.commissionCents===null));
      const topup=prices.find(p=>p.productKey==="gpt:philippinesTopup");
      assert.equal(topup.takeHomeCents,Math.round(2300*topup.rateBps/10000));
      assert.doesNotMatch(JSON.stringify(prices),/unitCents|costCents|shares|profitCents|quoteCents/i);
    }
    const upgrade = (agent,body)=>postJson(mf,"/api/agent/upgrade",{expectedAgentId:agent.id,...body},agent.headers);
    const profile = async agent=>(await mf.dispatchFetch("https://musetoken.store/api/agent/me",{headers:agent.headers})).json();
    const payloadFor = ([planId,expectedUnitPriceCents])=>({planId,expectedUnitPriceCents,requestId:randomUUID()});
    const first = payloadFor(upgrades[0]);
    assert.equal((await postJson(mf,"/api/orders",{...sample,...first,upgradeAgentId:basic.id})).status,400);
    assert.equal((await postJson(mf,"/api/orders",{...partnerOrder("partner-pro",1990),email:" PARTNER-BASIC@EXAMPLE.COM "})).status,409);
    assert.equal((await postJson(mf,"/api/agent/upgrade",first)).status,401);
    assert.equal((await upgrade(basic,{...first,expectedUnitPriceCents:1})).status,400);
    assert.equal((await upgrade(pro,first)).status,409);
    assert.equal((await upgrade(basic,{...first,expectedAgentId:pro.id})).status,409);
    const other = payloadFor(upgrades[1]);
    const competing = await Promise.all([upgrade(basic,first),upgrade(basic,other)]);
    assert.deepEqual(competing.map(r=>r.status).sort(),[201,409]);
    const pendingOrder = await competing.find(r=>r.status===201).json();
    assert.equal((await profile(basic)).pendingUpgradeId,pendingOrder.id);
    assert.equal((await upgrade(pro,{orderId:pendingOrder.id})).status,404);
    await db.prepare("UPDATE orders SET expiresAt=1 WHERE id=?").bind(pendingOrder.id).run();
    assert.equal((await (await upgrade(basic,{orderId:pendingOrder.id})).json()).status,"expired");

    async function payUpgrade(account,choice,tier,rateBps) {
      const data=payloadFor(choice);
      const result=await upgrade(account,data);
      const order=await result.json();
      assert.equal(result.status,201,order.message);
      assert.equal(order.amountCents,choice[1]);
      assert.equal(order.vibePay.outProductId,VIBE_PAY_DEFAULT_PRODUCTS[choice[0]]);
      assert.equal(seenConsults.at(-1).callback_url,"https://musetoken.store/agent/?view=agent-upgrade");
      assert.equal((await (await upgrade(account,data)).json()).id,order.id);
      const check=async ()=>(await upgrade(account,{orderId:order.id,forceVerify:true})).json();
      paidBuyers.add(order.id);
      tamperNextSignature=true;
      assert.equal((await check()).status,"pending");
      const upgradedAt=Date.now();
      await Promise.all([check(),check()]);
      assert.equal((await check()).status,"complete");
      await checkNotice("upgraded",upgradedAt);
      await checkMail(order.id+":reported",upgradedAt);
      assert.deepEqual((await profile(account)).membership,{tier,rateBps});
      assert.equal((await profile(account)).pendingUpgradeId,undefined);
      assert.ok((await db.prepare("SELECT appliedAt FROM partner_upgrades WHERE orderId=?").bind(order.id).first()).appliedAt);
      assert.equal((await upgrade(account,payloadFor(choice))).status,409);
    }
    await payUpgrade(basic,upgrades[0],"partner-pro",4000);
    const beforeMax=await profile(basic);
    const newSale=await (await postJson(mf,"/api/orders",{product:"muse",planId:"warranty",email:"upgraded-sale@example.com",
      method:"alipay",requestId:randomUUID(),acceptedTerms:true,referralCode:beforeMax.referralCode})).json();
    const saleRate=()=>db.prepare("SELECT rateBps FROM agent_order_attribution WHERE orderId=?").bind(newSale.id).first();
    assert.equal((await saleRate()).rateBps,4000);
    await payUpgrade(basic,upgrades[2],"partner-max",6500);
    assert.equal((await saleRate()).rateBps,4000);
    assert.deepEqual((await profile(basic)).upgradePlans,[]);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM agent_audit WHERE action='membership_upgrade'").first()).n,2);
    // Reaching ten gifts does not block ordinary free signup or start a paid order.
    await db.batch(Array.from({length:9},()=>db.prepare(
      "INSERT INTO agent_audit(action,productKey,amountCents,createdAt) VALUES('membership_free','partner-basic-gift',0,?)").bind(Date.now())));
    const {headers}=await freeSignup("upgrade-direct@example.com","christmas");
    const direct=await profile({headers});
    assert.deepEqual(await audit(direct.id),{productKey:"partner-basic",amountCents:0,rateBps:2000});
    await payUpgrade({id:direct.id,headers},upgrades[1],"partner-max",6500);
    stream.webSocket.close(1000);
    assert.equal(notifications.filter(n=>n.kind==="upgraded").length,3);
    const after=await profile({headers});
    assert.equal(after.referralCode,direct.referralCode);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM agent_audit WHERE action='membership_upgrade'").first()).n,3);
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM agent_audit WHERE action='membership_purchase'").first()).n,2);

    await t.test("独立老号只在系统核款后发对应库存，补货、并发回查和邮件异常不会重复发货", async () => {
      await db.prepare("DELETE FROM rate_limits").run();
      const runtime = await mf.getWorker();
      const checkQueue = () => runtime.scheduled({scheduledTime:Date.now(),cron:"*/5 * * * *"});
      const buyOld = async (label, options = {}) => {
        const response = await postJson(mf, "/api/orders", {
          product:"muse", planId:"museOld", expectedUnitPriceCents:1200, email:label+"@example.com",
          method:"alipay", acceptedTerms:true, requestId:randomUUID(), paymentMode:"exact-cents", ...options,
        });
        assert.equal(response.status, 201);
        return response.json();
      };
      const lookup = async order => {
        const response = await postJson(mf, "/api/orders/lookup", {id:order.id,token:order.token,forceVerify:true});
        assert.equal(response.status,200);
        return response.json();
      };
      const stock = async (id, product = "owner:museOld") => {
        const card = id + "@example.com----" + randomUUID() + "\nhttps://example.com/otp/" + id;
        await db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt,costCents) VALUES(?,?,?,?,?,?,?)")
          .bind(id,product,card,randomUUID(),id,Date.now(),150).run();
      };
      const assigned = async id => (await db.prepare("SELECT COALESCE(orderId,batchOrderId) AS assigned FROM inventory_cards WHERE id=?").bind(id).first()).assigned;
      const sends = order => dispatches.filter(m=>m.id==="supplier-delivery:"+order.id).length;
      const status = async order => (await db.prepare("SELECT status FROM orders WHERE id=?").bind(order.id).first()).status;
      await stock("old-expired");
      await db.prepare("INSERT INTO inventory_guides(product,tradeNo,content,expiresOn,updatedAt) VALUES('owner:museOld','old-expired','old','2000-01-01',?)").bind(Date.now()).run();
      await stock("bundle-only","muse310");
      await stock("old-available");
      const old = await buyOld("first-old");
      assert.equal((await lookup(old)).status,"pending");
      assert.equal(await assigned("old-available"),null);
      paidBuyers.add(old.id);
      await Promise.all([lookup(old),lookup(old)]);
      await waitForMail(old);
      assert.equal((await lookup(old)).status,"complete");
      assert.equal(await assigned("old-available"),old.id);
      assert.equal(sends(old),1);
      const history = await db.prepare("SELECT text FROM delivery_history WHERE orderId=? AND state='sent'").bind(old.id).first();
      assert.ok(history.text.includes("otp/old-available") && history.text.includes("充值卡需另购") && history.text.includes("封号可补"));

      const manual = await buyOld("manual-old",{method:"wechat"});
      assert.equal(manual.vibePay,undefined);
      await db.prepare("UPDATE orders SET status='processing',paidAt=?,reference='manual' WHERE id=?").bind(Date.now(),manual.id).run();
      const held = await buyOld("held-old",{referralCode:after.referralCode});
      await db.prepare("INSERT INTO commission_controls(orderId,state,updatedAt) VALUES(?,'hold',?)").bind(held.id,Date.now()).run();
      const bundle = await buyOld("paired",{planId:"muse310",expectedUnitPriceCents:5500});
      const delayed = await buyOld("delayed");
      for (const order of [held,bundle,delayed]) {
        paidBuyers.add(order.id);
        assert.equal((await lookup(order)).status,"processing");
      }
      await checkQueue();
      assert.equal(await status(delayed),"processing");
      assert.equal(await assigned("old-expired"),null);
      assert.equal(await assigned("bundle-only"),null);
      await stock("old-restocked");
      await checkQueue();
      await waitForMail(delayed);
      assert.equal(await assigned("old-restocked"),delayed.id);
      assert.equal(sends(delayed),1);

      const uncertain = await buyOld("uncertain");
      uncertainMail.add("supplier-delivery:"+uncertain.id);
      await stock("old-uncertain");
      paidBuyers.add(uncertain.id);
      await lookup(uncertain);
      await waitForMail(uncertain,"mail_unknown");
      assert.equal(await assigned("old-uncertain"),uncertain.id);
      await stock("old-spare");
      await checkQueue();
      await db.prepare("UPDATE commission_controls SET state='refunded' WHERE orderId=?").bind(held.id).run();
      await checkQueue();
      assert.equal(await assigned("old-spare"),null);
      assert.equal(await assigned("bundle-only"),null);
      for (const order of [manual,held,bundle]) {
        assert.equal(await status(order),"processing");
        assert.equal(sends(order),0);
      }
      for (const order of [old,delayed,uncertain]) assert.equal(sends(order),1);
      assert.equal(await status(uncertain),"processing");
    });
  }
});
