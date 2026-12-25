import { chromium, expect } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const base = "http://127.0.0.1:18935";
const ref = "b".repeat(32);
try {
  for (const wechat of [true, false]) {
    const page = await browser.newPage({
      viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 " +
        (wechat ? "MicroMessenger/8.0.50" : "Safari/604.1"),
    });
    await page.route("**/api/**", route => route.fulfill({json:{valid:true}}));
    await page.goto(base + "/?ref=" + ref);
    await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem("store-referral") || "null")?.code)).toBe(ref);
    const initial = await page.evaluate(() => history.length);
    let count = initial;
    for (const name of ["GPT", "Gmail", "Gemini", "Muse AI"]) {
      const tab = page.getByRole("tab", {name, exact:true});
      await tab.tap();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      if (!wechat) count++;
      expect(await page.evaluate(() => history.length)).toBe(count);
      expect(new URL(page.url()).searchParams.get("ref")).toBe(ref);
    }
    if (!wechat) {
      await page.goBack();
      await expect(page.getByRole("tab",{name:"Gemini",exact:true})).toHaveAttribute("aria-selected","true");
    }
    await page.close();
  }
  console.log("PASS mobile tab history and referral");
} finally {
  await browser.close();
}
