import { chromium, expect } from "@playwright/test";

const base = process.env.STORE_TEST_URL || "http://127.0.0.1:18935";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(new URL("/gpt/", base).href);
    const plans = page.locator(".gpt-plan-grid").first();
    for (const title of ["Plus 成品账号", "Plus 老号 · 15 天质保", "GPT 白号 · 可换绑"]) {
      await expect(plans.getByText(title, { exact: true })).toHaveCount(0);
    }
    await expect(plans.getByText("GPT Plus 代充", { exact: true })).toBeVisible();
    const plus = plans.locator("label").filter({hasText:"GPT Plus 独享成品号"});
    await expect(plus).toContainText("1 个月全程质保");
    await expect(plus).toContainText("¥90");
    await expect(plus).toContainText("推荐");
    await expect(plus).toContainText("可换绑邮箱");
    await expect(plans).not.toContainText("35 天质保");
    const viewport = page.locator("#muse-checkout-form");
    await viewport.evaluate(el => { el.scrollTop = 55; });
    const subtitle = await page.locator(".muse-checkout-heading .muse-subtitle").boundingBox();
    const list = await viewport.boundingBox();
    expect(list.y).toBeGreaterThanOrEqual(subtitle.y + subtitle.height);
    await viewport.evaluate(el => { el.scrollTop = 0; });
    const agreement = viewport.locator(".muse-agreement label");
    await agreement.scrollIntoViewIfNeeded();
    const positions = () => viewport.evaluate(el => [
      window.scrollY, el.closest(".muse-storefront").scrollTop, el.scrollTop,
    ]);
    const before = await positions();
    await agreement.getByText("我已阅读并同意").click();
    await expect(agreement.locator("input")).toBeChecked();
    expect(await positions()).toEqual(before);
    await agreement.click({ position: { x: 7, y: 7 } });
    await expect(agreement.locator("input")).not.toBeChecked();
    expect(await positions()).toEqual(before);
    await agreement.getByText("我已阅读并同意").click();
    const scrollIndex = width > 900 ? 2 : 0;
    expect(before[scrollIndex]).toBeGreaterThan(0);
    await page.mouse.wheel(0, -2000);
    await expect.poll(async () => (await positions())[scrollIndex]).toBe(0);
    if (width > 900) await expect(plus).toBeInViewport();
    await page.mouse.wheel(0, 2000);
    await expect(agreement).toBeInViewport();
    await expect(agreement.locator("input")).toBeChecked();
    const sections = page.getByRole("tablist", { name: "GPT 栏目" });
    await page.locator("#muse-quantity").selectOption("2");
    await sections.getByRole("tab", {name:/接码/}).click();
    await expect(page.locator("#muse-checkout-title")).toHaveText("Codex 接码");
    await expect(page.locator(".muse-offer")).toHaveCount(1);
    await expect(page.locator(".muse-offer")).toContainText("Codex Verify Phone");
    await expect(page.locator("#muse-quantity")).toHaveValue("1");
    await expect(page.locator(".muse-order-total strong")).toContainText("¥5.90");
    await expect(page.locator("#muse-checkout-form input[type=checkbox]")).not.toBeChecked();
    await sections.getByRole("tab", {name:/接码/}).press("ArrowLeft");
    await expect(plus).toBeVisible();
    await expect(page.locator(".muse-order-total strong")).toContainText("¥90");
    await page.close();
  }
  console.log("PASS: retired GPT products are hidden at mobile and desktop widths");
} finally {
  await browser.close();
}
