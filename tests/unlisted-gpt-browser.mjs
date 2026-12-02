import { chromium, expect } from "@playwright/test";

const base = process.env.STORE_TEST_URL || "http://127.0.0.1:18935";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(new URL("/gpt/", base).href);
    const plans = page.locator(".gpt-plan-grid");
    for (const title of ["Plus 成品账号", "Plus 老号 · 15 天质保", "GPT 白号 · 可换绑"]) {
      await expect(plans.getByText(title, { exact: true })).toHaveCount(0);
    }
    for (const title of ["1个月半价资格账号", "GPT Plus 代充", "GPT Plus 成品号质保35天"]) {
      await expect(plans.getByText(title, { exact: true })).toBeVisible();
    }
    const cards = plans.locator("label");
    await expect(cards.first()).toContainText("GPT Plus 成品号质保35天");
    await expect(cards.first()).toContainText("¥108");
    const recommendation = cards.first().getByText("推荐");
    await expect(recommendation).toHaveCSS("background-color", "rgb(29, 78, 216)");
    await expect(recommendation).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(cards.first()).toContainText("一个月到期后可赠送一个月");
    await expect(cards.nth(3)).toContainText("1个月半价资格账号");
    await page.close();
  }
  console.log("PASS: retired GPT products are hidden at mobile and desktop widths");
} finally {
  await browser.close();
}
