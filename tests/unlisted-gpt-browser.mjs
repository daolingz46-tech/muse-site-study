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
    for (const title of ["1个月半价资格账号", "GPT Plus 代充", "越南实卡 Plus · 30 天质保"]) {
      await expect(plans.getByText(title, { exact: true })).toBeVisible();
    }
    await page.close();
  }
  console.log("PASS: retired GPT products are hidden at mobile and desktop widths");
} finally {
  await browser.close();
}
