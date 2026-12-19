import { chromium, expect } from "@playwright/test";

const base = process.env.TEST_BASE_URL || "http://127.0.0.1:18935";
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error("Only a local test server is allowed");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const referralCode = "a".repeat(32);
let agentLoggedIn = false;
let ordersAgentId = "test";

let withdrawalRequest;
const pending = {id:"f".repeat(64),agentId:"test",agentName:"测试代理",amountCents:100,status:"pending",requestedAt:Date.now(),approvedAt:null,dueAt:null,paidAt:null};
const agents = [];
const rules = [];
const products = [{ productKey: "museAccount", name: "Muse 成品账号", priceCents: 1200, category: "Muse" }];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route("**/api/**", async route => {
    const url = new URL(route.request().url());
    const respond = (data, status = 200) => route.fulfill({ status, json: data });
    if (url.pathname === "/api/agent/login") { agentLoggedIn = true; return respond({ ok: true }); }
    if (url.pathname === "/api/agent/logout") { agentLoggedIn = false; return respond({ ok: true }); }
    if (url.pathname === "/api/agent/me") return agentLoggedIn ? respond({ id: "test", name: "测试代理", referralCode }) : respond({ message: "请登录" }, 401);
    if (url.pathname === "/api/agent/orders") return agentLoggedIn ? respond({ agentId: ordersAgentId, orders: [{ code: "1234", title: "Muse 成品账号", status: "complete", createdAt: Date.now(), commissionCents: 0, ruleVersion: 0, commissionState:"unconfigured" }] }) : respond({ message: "请登录" }, 401);
    if (url.pathname === "/api/agent/balance") return agentLoggedIn ? respond({agentId:"test",availableCents:500,pendingCents:100,reservedCents:0,paidCents:0,debtCents:0,reserveShortfallCents:0,hasHold:false}) : respond({message:"请登录"},401);
    if (url.pathname === "/api/agent/payout-code") return respond({ id:"mock-code" });
    if (url.pathname === "/api/agent/withdrawals" && route.request().method() === "POST") { withdrawalRequest = route.request().postDataJSON(); return respond({withdrawal:pending}); }
    if (url.pathname === "/api/agent/withdrawals") return agentLoggedIn ? respond({agentId:"test",withdrawals:[]}) : respond({message:"请登录"},401);
    if (url.pathname === "/api/admin/orders") return respond({ orders: [], count: { total: 0 }, page: 0, summary: { total: 0, awaiting: 0, processing: 0, completed: 0, revenueCents: 0, todayCents: 0 } });
    if (url.pathname === "/api/admin/agent-rate") {
      expect(route.request().postDataJSON()).toEqual({id:"test",productKeys:["museAccount"],rateBps:3250});
      return respond({ok:true});
    }
    if (url.pathname === "/api/admin/agents") return respond({ agents, rules, products });
    if (url.pathname === "/api/admin/owner-withdrawals") return respond({withdrawals:[pending],page:0,hasMore:false});
    if (url.pathname === "/api/admin/owner-withdrawal-action") { const input=route.request().postDataJSON(); if (input.action === "approve") { pending.status="approved";pending.approvedAt=Date.now();pending.dueAt=Date.now()+86400000; } return respond({ok:true}); }
    if (url.pathname === "/api/admin/agent-create") { agents.push({ id: "test", name: "测试代理", referralCode, status: "active", orderCount: 0, completedOrderCount: 0 }); return respond({ name: "测试代理", referralCode }); }
    if (url.pathname === "/api/admin/agent-rule") { const input = route.request().postDataJSON(); rules.splice(0, rules.length, { ...input, updatedAt: Date.now() }); return respond({ ok: true }); }
    if (url.pathname === "/api/admin/agent-status") { agents[0].status = route.request().postDataJSON().status; return respond({ ok: true }); }
    if (url.pathname === "/api/admin/withdrawal-count") return respond({count:0});
    if (url.pathname === "/api/agent/prices") return respond({ items:[] });
    if (url.pathname === "/api/admin/visits") return respond({ summary: { total: 0, today: 0, last7Days: 0 }, recent: [] });
    if (url.pathname === "/api/admin/catalog") return respond({ products: [], otherBatches: [] });
    if (url.pathname === "/api/admin/tutorial") return respond({ title: "教程", blocks: [], updatedAt: null });
    return respond({});
  });
  const admin = await context.newPage();
  admin.on("pageerror", error => { throw error; });
  admin.on("dialog", dialog => dialog.accept());
  let documents = 0;
  admin.on("request", request => { if (request.resourceType() === "document") documents++; });
  await admin.goto(`${base}/admin/`);
  await expect(admin.locator("#agent-management")).toHaveCount(0);
  await admin.getByRole("button", { name: "代理管理", exact: true }).click();
  await expect(admin).toHaveURL(/\/admin\/\?view=agent-list$/);
  const section = admin.locator("#agent-management");
  await expect(section.getByRole("heading", { name: "代理概览" })).toBeVisible();
  await expect(section.getByLabel("店主审核密码")).toHaveCount(0);
  await expect(section.locator("#payout-review")).toHaveCount(0);
  await admin.getByRole("link",{name:"提现审核"}).click();
  await expect(section.getByRole("button", { name: "批准提现" })).toBeVisible();
  await section.getByRole("button", { name: "批准提现" }).click();
  await expect(section.getByRole("button", { name: "锁定并开始人工打款" })).toBeDisabled();
  await admin.getByRole("link",{name:"风险管理"}).click();
  await expect(section.locator("#commission-review")).toBeVisible();
  await expect(section.locator("#payout-review")).toBeHidden();
  await admin.getByRole("link",{name:"代理列表"}).click();
  await section.getByRole("button", { name: "创建代理" }).click();
  await section.getByLabel("代理名称").fill("测试代理");
  await section.getByLabel("设置登录密码").fill("Test-password-2026");
  await section.getByRole("button", { name: "确认创建" }).click();
  await expect(section.locator(".wb-agent-list").getByText("测试代理", { exact: true })).toBeVisible();
  await section.locator("summary").filter({hasText:"商品分佣"}).click();
  await section.getByLabel("选择商品").selectOption("*");
  await section.getByLabel("毛利分佣比例").fill("32.5");
  await section.getByRole("button",{name:"应用到全部商品"}).click();
  await expect(section.getByText(/测试代理 已按毛利的 32.5%/)).toBeVisible();
  await admin.getByRole("link",{name:"商品佣金"}).click();
  await expect(section.locator("#agent-list")).toBeHidden();
  const rule = section.locator("form.wb-agent-rule").first();
  await rule.getByLabel("每单佣金（元）").fill("3.00");
  await rule.getByRole("button", { name: "保存" }).click();
  await expect(section.getByText("当前佣金 ¥3.00", { exact: false })).toBeVisible();
  expect(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await admin.getByRole("button",{name:"商品与库存"}).click();
  await expect(admin.getByRole("button",{name:"商品与库存"})).toHaveAttribute("aria-current","page");
  await admin.goBack();
  await expect(admin.getByRole("link",{name:"商品佣金"})).toHaveAttribute("aria-current","page");
  expect(documents).toBe(1);
  await expect(admin.locator(".owner-header")).toHaveCount(1);
  await expect(admin.locator(".wb-login")).toHaveCount(0);
  await admin.goto(`${base}/admin/agents/?view=payout-review`);
  await expect(admin).toHaveURL(/\/admin\/\?view=payout-review$/);
  await expect(admin.locator("#payout-review")).toBeVisible();
  await admin.getByRole("button",{name:"订单",exact:true}).click();
  await expect(admin.getByRole("heading",{name:"订单工作台"})).toBeVisible();
  const agent = await context.newPage();
  await agent.goto(`${base}/agent/`);
  await agent.getByLabel("代理编号").fill(referralCode);
  await agent.getByLabel("登录密码").fill("Test-password-2026");
  await agent.getByRole("button", { name: "登录", exact: true }).click();
  await expect(agent.getByText("你好，测试代理")).toBeVisible();
  await expect(agent.getByText("未配置佣金")).toBeVisible();
  await agent.getByRole("link",{name:"推广链接"}).click();
  await expect(agent.locator("#agent-orders")).toBeHidden();
  await expect(agent.getByLabel("你的推广链接")).toHaveValue(`https://musetoken.store/?ref=${referralCode}`);
  await agent.getByRole("link",{name:"佣金提现"}).click();
  await agent.locator("#payout-image").setInputFiles({name:"test.png",mimeType:"image/png",buffer:Buffer.from("mock")});
  await agent.getByLabel("提现金额（元）").fill("1.00");
  await agent.getByRole("button", {name:"申请提现"}).click();
  await expect.poll(() => withdrawalRequest?.amountCents).toBe(100);
  expect(withdrawalRequest.expectedAgentId).toBe("test");
  await expect(agent.getByText("提现申请已提交，等待店主审核。")).toBeVisible();
  expect(await agent.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  ordersAgentId = "different-agent";
  await agent.getByRole("button", { name: "刷新" }).first().click();
  await expect(agent.getByText("代理账号状态已变化，请重新登录")).toBeVisible();
  await expect(agent.getByText("1234", { exact: false })).toHaveCount(0);
  ordersAgentId = "test";
  await agent.getByLabel("登录密码").fill("Test-password-2026");
  await agent.getByRole("button", { name: "登录", exact: true }).click();
  await expect(agent.getByText("你好，测试代理")).toBeVisible();
  await agent.getByRole("button", { name: "退出登录" }).click();
  await expect(agent.getByLabel("登录密码")).toBeVisible();
  console.log("PASS: mobile admin agent setup and commission settings; agent login, orders, and logout");
} finally { await browser.close(); }
