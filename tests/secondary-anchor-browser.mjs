import { chromium, expect } from "@playwright/test";
import { resolve, sep } from "node:path";

// Exercise the exported storefront with a fixed public catalog and no real APIs.
const browser = await chromium.launch({ channel: "chrome" });
const base = "http://127.0.0.1";
try {
  for (const [width, height, reduced] of [[2048,1018,false], [1440,900,false], [1280,720,false], [390,844,false], [350,720,true]]) {
    const page = await browser.newPage({
      viewport: { width, height }, deviceScaleFactor: width === 2048 ? 1.25 : 1,
      reducedMotion: reduced ? "reduce" : "no-preference",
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
    const offers = page.locator(".muse-panel-motion:not([inert]) .muse-offer");
    const panel = page.locator(".muse-checkout-card");
    await expect(offers).toHaveCount(3);
    await page.waitForTimeout(500);
    // Keep the origin across the entire journey, including different brands.
    const first = await panel.boundingBox();
    const firstBar = await page.locator(".muse-subtabs").boundingBox();
    const route = width === 2048 || width === 390
      ? ["gpt", "muse", "gmail", "gemini", "mail", "muse", "gpt"]
      : ["gpt", "muse", "gpt"];
    for (const id of route) {
      const samples = await page.evaluate(id => new Promise(done => {
        const series = [];
        let start;
        const card = document.querySelector(".muse-checkout-card");
        requestAnimationFrame(t => {
          start = t;
          measure(t);
          document.getElementById("tab-" + id).click();
        });
        function measure(t) {
          const box = card.getBoundingClientRect();
          const bar = card.querySelector(".muse-panel-motion:not([inert]) .muse-subtabs");
          series.push([box.y, box.height, bar?.getBoundingClientRect().y]);
          if (t - start < 620) requestAnimationFrame(measure);
          else done(series);
        }
      }), id);
      for (const [y,,navY] of samples) {
        expect(Math.abs(y - first.y)).toBeLessThan(.1);
        if (navY != null) expect(Math.abs(navY - firstBar.y)).toBeLessThan(.1);
      }
      // Three Muse cards now occupy the same number of rows as the GPT catalog.
      if (width < 1024 && !reduced && id === "gpt") {
        const heights = samples.map(s => s[1]);
        if (heights[0] === heights.at(-1)) expect(new Set(heights).size).toBe(1);
        else expect(new Set(heights).size).toBeGreaterThan(3);
      }
      await expect(page.locator("[data-previous]")).toHaveCount(0);
      await expect(page.locator("#tab-" + id)).toHaveAttribute("aria-selected", "true");
    }
    await expect(offers).toHaveCount(3);
    const recommended = offers.filter({ hasText: "推荐" });
    await expect(recommended).toHaveCount(1);
    await expect(recommended).toContainText("可换绑邮箱");
    await expect(recommended).toContainText("¥90");
    await page.waitForTimeout(640);
    await page.evaluate(() => window.scrollTo(0, Math.min(110, document.documentElement.scrollHeight - innerHeight)));
    const anchor = await panel.boundingBox();
    const bar = await page.locator(".muse-subtabs").boundingBox();
    const frames = await page.evaluate(() => new Promise(done => {
      const data = [];
      const start = performance.now();
      document.querySelector("#gpt-section-1").click();
      function measure(t) {
        const box = document.querySelector(".muse-checkout-card").getBoundingClientRect();
        const nav = document.querySelector(".muse-subtabs").getBoundingClientRect();
        data.push([box.x,box.y,box.width,Math.round(box.height),nav.y]);
        if (t - start < 620) requestAnimationFrame(measure);
        else done(data);
      }
      requestAnimationFrame(measure);
    }));
    const sizes = frames.map(frame => frame[3]);
    for (const [x,y,w,,navY] of frames) {
      expect([x,w]).toEqual([anchor.x,anchor.width]);
      expect(Math.abs(y - anchor.y)).toBeLessThan(.1);
      expect(Math.abs(navY - bar.y)).toBeLessThan(.1);
    }
    if (reduced || width >= 1024) expect(new Set(sizes).size).toBeLessThanOrEqual(2);
    else {
      expect(new Set(sizes).size).toBeGreaterThan(3);
      expect(sizes).toEqual([...sizes].sort((a,b) => b-a));
    }
    await expect(offers).toHaveCount(1);
    await page.locator("#gpt-section-1").press("ArrowLeft");
    await expect(page.locator("#gpt-section-0")).toBeFocused();
    await expect(offers).toHaveCount(3);
    await page.waitForTimeout(480);
    expect(Math.abs((await panel.boundingBox()).y - anchor.y)).toBeLessThan(.1);
    for (const section of [1,0,1,0,1]) {
      await page.locator("#gpt-section-" + section).evaluate(el => el.click());
      await page.waitForTimeout(47);
    }
    await page.waitForTimeout(620);
    await expect(offers).toHaveCount(1);
    await expect(offers).toContainText("Codex");
    expect(Math.abs((await panel.boundingBox()).y - anchor.y)).toBeLessThan(.1);
    await page.locator("#tab-muse").click();
    await page.waitForTimeout(430);
    const museTop = (await panel.boundingBox()).y;
    for (const id of ["subtab-muse-token", "subtab-muse"]) {
      await page.locator("#" + id).evaluate(el => el.click());
      await page.waitForTimeout(560);
      await expect(page.locator("#" + id)).toHaveAttribute("aria-selected", "true");
      expect(Math.abs((await panel.boundingBox()).y - museTop)).toBeLessThan(.1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
    console.log("PASS", width, reduced ? "reduced motion" : "height transition", new Set(sizes).size);
    await page.close();
  }
} finally {
  await browser.close();
}
