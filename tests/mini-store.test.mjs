import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const read = extension => readFileSync(new URL("../miniprogram/pages/store/index." + extension, import.meta.url), "utf8");
const source = read("js");

function setup() {
  const requests = [], images = [], links = [], routes = [];
  const order = {id:"local", title:"测试商品", token:"local", status:"pending", amountCents:800, feeCents:9,
    method:"wechat", qrImageUrl:"/api/payment-qr/wechat", expiresAt:Date.now()+60000};
  const responses = {orders:order,"orders/lookup":order};
  let page, sequence = 0;
  const wx = {
    getRandomValues({success}) { success({randomValues:new Uint8Array(16).fill(++sequence)}); },
    request({url,data,success,fail}) {
      const path = new URL(url).pathname.slice(5);
      requests.push({path,data});
      if (!responses[path]) return fail();
      success({statusCode:200,data:responses[path]});
    },
    showModal({content,success}) { assert.match(content,/8\.09/); success({confirm:true}); },
    setStorageSync() {},
    setClipboardData({data}) { links.push(data); },
    previewImage({urls}) { images.push(...urls); },
    navigateTo({url}) { routes.push(url); }
  };
  vm.runInNewContext(source,{wx, Page(p) { page=p; }});
  page.setData = fields => Object.assign(page.data, fields);
  page.setData({email:"buyer@example.test", accepted:true});
  return { page, order, requests, images, links, routes, responses };
}

test("店主入口和尾数收款，无需订单备注", async () => {
  const {page,requests,routes,images,responses,order} = setup();
  assert.match(read("wxml"), /bindtap="admin"/);
  assert.doesNotMatch(read("wxml"), /付款备注|复制订单码/);
  page.admin();
  assert.deepEqual(routes,["/pages/index/index"]);
  await page.create();
  assert.equal(requests[0].data.paymentMode,"exact-cents");
  assert.equal(requests[0].data.expectedUnitPriceCents,800);
  assert.equal(page.data.order.total,"8.09");
  await page.qr();
  assert.equal(requests.at(-1).path,"orders/lookup");
  assert.equal(images.length,1);
  responses["orders/report"] = {...order,status:"reported"};
  await page.report();
  assert.equal(requests.at(-1).data.remarkConfirmed,undefined);
  assert.equal(page.data.order.status,"reported");
});

test("请求超时重试保留编号，收件人、邀请码或支付方式变更重建编号", async () => {
  const {page,requests,responses} = setup();
  responses.orders = null;
  page.category({currentTarget:{dataset:{category:"token"}}});
  page.setData({accepted:true,inviteCode:"sample"});
  await page.create();
  await page.create();
  page.input({currentTarget:{dataset:{field:"email"}},detail:{value:"second@example.test"}});
  await page.create();
  page.input({currentTarget:{dataset:{field:"inviteCode"}},detail:{value:"another"}});
  await page.create();
  page.method({currentTarget:{dataset:{value:"alipay"}}});
  await page.create();
  const ids = requests.map(r=>r.data.requestId);
  assert.equal(ids.length,5);
  assert.equal(ids[0],ids[1]);
  assert.equal(new Set(ids).size,4);
});

test("历史订单刷新失败、已核款、已过期或金额变化时不打开收款码", async () => {
  for (const update of [null,{status:"processing"},{status:"expired"},{expiresAt:1},{feeCents:1}]) {
    const {page,images,order,responses} = setup();
    page.save(order);
    responses["orders/lookup"] = update && {...order,...update};
    await page.qr();
    assert.equal(images.length,0);
  }
});

test("支付宝直连仅使用私密订单页，历史缓存不含交付内容", async () => {
  const {page,images,order,links} = setup();
  Object.assign(order,{vibePay:{decision:"PURCHASE_REQUIRED"},method:"alipay",feeCents:0,deliveryText:"sample"});
  page.save(order);
  assert.equal(page.data.history[0].deliveryText,undefined);
  await page.qr();
  assert.equal(page.data.order.total,"8.00");
  assert.equal(images.length,0);
  assert.equal(links[0],"https://musetoken.store/#order=local&token=local");
});

test("活动价绑定下单单价，活动结束恢复日常价，店主停售拦截创建", async () => {
  const {page,requests,responses} = setup();
  const promo = {priceCents:699,endsAt:Date.now()+60000};
  responses["catalog/custom"] = {prices:{museWarranty:750},promotions:{museWarranty:promo}};
  await page.getStock();
  page.quantity({detail:{value:1}});
  assert.equal(page.data.total,"13.98");
  page.setData({accepted:true});
  await page.create();
  assert.equal(requests.at(-1).data.expectedUnitPriceCents,699);
  page.back();
  promo.endsAt = 1;
  responses["catalog/custom"].holds = {museWarranty:"soldOut"};
  await page.getStock();
  assert.equal(page.data.total,"15.00");
  page.setData({accepted:true});
  await page.create();
  assert.equal(requests.filter(r=>r.path==="orders").length,1);
});
