import { chromium, expect } from "@playwright/test";
import { resolve, sep } from "node:path";

// Exercise the exported storefront with a fixed public catalog and no real APIs.
const browser = await chromium.launch({ channel: "chrome" });
const base = "http://127.0.0.1";
try {
  for (const [width, height, reduced] of [[1440,900,false], [390,844,false], [350,720,true]]) {
    const page = await browser.newPage({
      viewport: { width, height }, reducedMotion: reduced ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message.slice(0, 100)));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== base || !["HEAD", "GET"].includes(route.request().method())) return route.abort();
      if (/^\/(fixtures\/catalog-custom.json|api\/catalog\/custom)$/.test(url.pathname)) {
        return route.fulfill({ json: { items: [{
          category: "GPT", title: "GPT Pro 100 美元档 · 30 天直充", id: "example",
          priceCents: 65000, description: "30 天直充",
        }] } });
      }
      if (/^\/(api|fixtures)\//.test(url.pathname)) return route.fulfill({ json: {} });
      const path = resolve("out", "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
      if (!path.startsWith(resolve("out") + sep)) return route.abort();
      return route.fulfill({ path }).catch(() => route.abort());
    });
    await page.goto(base + "/account/");
    const offers = page.locator(".muse-showcase .muse-offer");
    const panel = page.locator(".muse-checkout-card");
    await expect(offers).toHaveCount(2);
    await page.waitForTimeout(500);
    const anchor = await panel.boundingBox();
    await page.locator("#tab-gpt").click();
    await expect(offers).toHaveCount(3);
    await page.waitForTimeout(540);
    const cards = await offers.evaluateAll(list => list.map(item => item.getBoundingClientRect().toJSON()));
    if (width > 900) {
      expect(cards[0].width).toBeGreaterThan(cards[1].width * 2);
      expect(cards[1].top).toEqual(cards[2].top);
    }
    expect(cards[0].bottom).toBeLessThan(height);
    await expect(panel).not.toContainText("销量 0");
    const frames = await page.evaluate(() => new Promise(done => {
      const data = [];
      const start = performance.now();
      document.querySelector("#gpt-section-1").click();
      function measure(t) {
        const box = document.querySelector(".muse-checkout-card").getBoundingClientRect();
        data.push([box.x,box.y,box.width,Math.round(box.height)]);
        if (t - start < 620) requestAnimationFrame(measure);
        else done(data);
      }
      requestAnimationFrame(measure);
    }));
    const sizes = frames.map(frame => frame[3]);
    for (const [x,y,w] of frames) expect([x,y,w]).toEqual([anchor.x,anchor.y,anchor.width]);
    if (reduced) expect(new Set(sizes).size).toBeLessThanOrEqual(2);
    else {
      expect(new Set(sizes).size).toBeGreaterThan(3);
      expect(sizes).toEqual([...sizes].sort((a,b) => b-a));
    }
    await expect(offers).toHaveCount(1);
    await page.locator("#gpt-section-1").press("ArrowLeft");
    await expect(page.locator("#gpt-section-0")).toBeFocused();
    await expect(offers).toHaveCount(3);
    for (const id of ["tab-gmail","tab-gemini","tab-gpt","tab-muse","tab-mail"]) {
      await page.locator("#" + id).evaluate(el => el.click());
      await page.waitForTimeout(36);
    }
    await expect(page.locator("#muse-showcase-title")).toHaveText("Mail.com 邮箱");
    await expect(offers).toHaveCount(1);
    await expect(offers.locator("img")).toHaveAttribute("src", /mail-icon\.svg$/);
    await offers.click();
    await expect(page.locator(".muse-buy[open] h2")).toContainText("Mail.com");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
    console.log("PASS", width, reduced ? "reduced motion" : "height transition", new Set(sizes).size);
    await page.close();
  }
} finally {
  await browser.close();
}
