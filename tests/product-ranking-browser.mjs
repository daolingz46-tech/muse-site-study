// Run after `npm run build:store`. Serves only the local static export and mocked APIs.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [375, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 860 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));

    const customItems = [
      { id: "u20", title: "Gemini Ultra 20X · 独享月卡", category: "Gemini", description: "Ultra 20X 说明", priceCents: 188800, goodsNo: "", instructions: "", active: true },
      { id: "u5", title: "Gemini Ultra 5X · 独享月卡", category: "Gemini", description: "Ultra 5X 说明", priceCents: 64800, goodsNo: "", instructions: "", active: true },
      { id: "pro1m", title: "Gemini Pro · 独享月卡", category: "Gemini", description: "Pro 月卡说明", priceCents: 12800, goodsNo: "", instructions: "", active: true },
      { id: "u10", title: "Gemini Ultra 10X · 独享月卡", category: "Gemini", description: "Ultra 10X 说明", priceCents: 118800, goodsNo: "", instructions: "", active: true },
      { id: "plus1m", title: "Gemini Plus · 独享月卡", category: "Gemini", description: "Plus 月卡说明", priceCents: 6800, goodsNo: "", instructions: "", active: true },
    ];
    const displayOrder = {};
    const savedCalls = [];

    await page.route("**/*", route => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (!path.startsWith("/api/")) {
        const file = "out" + path + (path.endsWith("/") ? "index.html" : "");
        return existsSync(file) ? route.fulfill({ path: file }) : route.abort();
      }
      const key = path.split("/").at(-1);
      if (key === "custom") {
        return route.fulfill({ json: { items: customItems, holds: { geminiPro3m: "soldOut" }, displayOrder, prices: {} } });
      }
      if (key === "catalog-preferences") {
        const payload = req.postDataJSON();
        savedCalls.push(payload);
        if (payload.action === "order") displayOrder[payload.section] = payload.keys;
        return route.fulfill({ json: { ok: true } });
      }
      if (key === "catalog") {
        const base = { fulfillment: "manual", batches: [], sales: 0, inventory: null, lastCost: null };
        const products = [
          { ...base, key: "geminiPro3m", category: "Gemini", title: "Gemini Pro · 3 个月兑换码", priceCents: 4900, saleState: "soldOut" },
          ...customItems.map(item => ({
            ...base, key: "custom:" + item.id, editable: item, category: item.category,
            title: item.title, priceCents: item.priceCents, saleState: "normal",
          })),
          { ...base, key: "vietnamPlus30", category: "GPT", title: "GPT Plus 独享成品号 · 1 个月全程质保", priceCents: 9000, saleState: "normal" },
          { ...base, key: "philippinesTopup", category: "GPT", title: "GPT Plus 代充", priceCents: 12800, saleState: "normal" },
        ];
        return route.fulfill({ json: { displayOrder, products, inactive: [], otherBatches: [] } });
      }
      if (key === "orders") return route.fulfill({ json: { orders: [], summary: { total: 0, awaiting: 0, processing: 0, completed: 0, revenueCents: 0, todayCents: 0 }, count: { total: 0 } } });
      if (key === "navigation") return route.fulfill({ json: { tabs: ["muse", "gpt", "gemini", "claude", "mail", "gmail"] } });
      if (key === "inventory") return route.fulfill({ json: { available: 0, gpt: [] } });
      if (key === "availability") return route.fulfill({ json: { stock: {} } });
      if (key === "sales" || key === "announcement" || key === "skin" || key === "gemini-offer" || key === "withdrawal-count") {
        return route.fulfill({ json: {} });
      }
      return route.fulfill({ json: {} });
    });

    // 1. Verify storefront defaults to Plus -> Pro -> Ultra (5x -> 10x -> 20x) when no displayOrder is saved.
    await page.goto("https://musetoken.store/gemini/");
    await page.locator(".muse-offer").filter({ hasText: "Gemini Ultra 20X" }).waitFor();
    const initialTitles = await page.locator(".muse-offer h2, .muse-offer h3, .muse-offer-brand").allTextContents();
    const normalizedInitial = initialTitles.map(t => t.replace(/\s+/g, " ").trim());
    assert.ok(normalizedInitial[0].includes("Gemini Plus"), `expected Plus first, got: ${normalizedInitial}`);
    assert.ok(normalizedInitial[1].includes("Gemini Pro · 独享月卡"), `expected Pro monthly 2nd, got: ${normalizedInitial}`);
    assert.ok(normalizedInitial[2].includes("Gemini Pro · 3 个月兑换码"), `expected Pro 3m 3rd, got: ${normalizedInitial}`);
    assert.ok(normalizedInitial[3].includes("Gemini Ultra 5X"), `expected Ultra 5X 4th, got: ${normalizedInitial}`);
    assert.ok(normalizedInitial[4].includes("Gemini Ultra 10X"), `expected Ultra 10X 5th, got: ${normalizedInitial}`);
    assert.ok(normalizedInitial[5].includes("Gemini Ultra 20X"), `expected Ultra 20X 6th, got: ${normalizedInitial}`);

    // 2. Verify admin backend `商品排位` tab can adjust order manually and via `按等级排序`.
    await page.goto("https://musetoken.store/admin/?view=goods");
    await page.getByRole("button", { name: "商品排位", exact: true }).click();
    await page.getByText("分类内商品排位", { exact: true }).waitFor();

    const geminiCard = page.locator(".rank-card").filter({ has: page.locator("h3", { hasText: "Gemini" }) });
    await geminiCard.waitFor();
    assert.ok(await geminiCard.evaluate(el => el.scrollWidth <= el.clientWidth + 1), `overflow at width ${width}`);

    // Move Ultra 5X to position 1 via the position dropdown and save.
    await geminiCard.getByLabel("Gemini Ultra 5X · 独享月卡 排位").selectOption("0");
    await geminiCard.getByRole("button", { name: "保存排位" }).click();
    await geminiCard.getByText(/Gemini 商品排位已保存/).waitFor();
    assert.equal(savedCalls.at(-1).section, "Gemini");
    assert.equal(savedCalls.at(-1).keys[0], "custom:u5");

    // Verify storefront reflects the admin-saved custom order.
    await page.goto("https://musetoken.store/gemini/");
    await page.locator(".muse-offer").filter({ hasText: "Gemini Ultra 5X" }).waitFor();
    const customTitles = (await page.locator(".muse-offer-brand").allTextContents()).map(t => t.replace(/\s+/g, " ").trim());
    assert.ok(customTitles[0].includes("Gemini Ultra 5X"), `expected custom saved Ultra 5X first, got: ${customTitles}`);

    // Return to admin `商品排位` and click `按等级排序` to restore Plus -> Pro -> Ultra 5x/10x/20x.
    await page.goto("https://musetoken.store/admin/?view=goods");
    await page.getByRole("button", { name: "商品排位", exact: true }).click();
    await geminiCard.waitFor();
    await geminiCard.getByRole("button", { name: "按等级排序" }).click();
    await geminiCard.getByRole("button", { name: "保存排位" }).click();
    await geminiCard.getByText(/Gemini 商品排位已保存/).waitFor();
    assert.deepEqual(savedCalls.at(-1).keys, [
      "custom:plus1m",
      "custom:pro1m",
      "geminiPro3m",
      "custom:u5",
      "custom:u10",
      "custom:u20",
    ]);

    assert.deepEqual(errors, []);
    console.log(width, "product ranking passed");
    await page.close();
  }
} finally {
  await browser.close();
}
