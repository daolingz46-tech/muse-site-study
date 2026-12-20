import { chromium, expect } from "@playwright/test";
import { resolve, sep } from "node:path";

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1" || url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
      const path = resolve("out", "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
      if (!path.startsWith(resolve("out") + sep)) return route.abort();
      return route.fulfill({ path }).catch(() => route.abort());
    });
    await page.goto("http://127.0.0.1/account/");
    await page.locator('[data-brand=muse] img').evaluate(img => img.decode());
    const motion = await page.evaluate(async () => {
      const frame = document.querySelector(".muse-logo-composition");
      const layers = Array.from(frame.querySelectorAll(".muse-logo-layer"));
      const samples = [];
      for (const id of ["subtab-muse-token", "subtab-muse", "tab-gpt", "gpt-section-1", "gpt-section-0", "tab-muse"]) {
        const secondary = !id.startsWith("tab-");
        const before = frame.querySelector('[aria-hidden=false] img');
        document.getElementById(id).click();
        const start = performance.now();
        do {
          await new Promise(resolve => requestAnimationFrame(resolve));
          const visible = layers.map(layer => {
            const style = getComputedStyle(layer);
            return style.visibility === "visible" ? Number(style.opacity) : 0;
          });
          samples.push({
            stable: frame.isConnected && (!secondary || (before === frame.querySelector('[aria-hidden=false] img')
              && getComputedStyle(before.closest(".muse-logo-layer")).opacity === "1")),
            total: visible.reduce((a,b) => a + b, 0),
            blending: visible.filter(value => value > 0).length > 1,
          });
        } while (performance.now() - start < 550);
      }
      return samples;
    });
    expect(motion.every(sample => sample.stable && sample.total > .95)).toBe(true);
    expect(motion.some(sample => sample.blending)).toBe(true);
    for (const tab of ["muse", "gpt", "mail", "gmail", "gemini"]) {
      await page.locator("#tab-" + tab).click();
      const stage = page.locator(".muse-product-stage.is-" + tab);
      const active = stage.locator('.muse-logo-layer[data-brand=' + tab + '][aria-hidden=false]');
      await expect(active).toHaveCSS("opacity", "1");
      const logos = active.locator('img[src*="/glass/"]');
      await expect(logos).toHaveCount(tab === "gemini" ? 2 : 1);
      await expect(stage.locator(".muse-trust-line")).toBeVisible();
      await logos.evaluateAll(images => Promise.all(images.map(img => img.decode())));
      const floating = active.locator(".muse-logo-inner, .gemini-floating-logo");
      await expect(floating).toHaveCSS("animation-name", tab === "gemini" ? "gemini-float" : "muse-float");
      await expect(floating).toHaveCSS("animation-duration", "7.5s");
      const frame = stage.locator(".muse-logo-composition");
      expect(await frame.evaluate(el => getComputedStyle(el, "::before").animationName)).toBe("muse-motes");
      // Freeze only the idle motion so pointer input can be tested independently.
      await frame.evaluate(el => {
        for (const animation of el.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = 1000;
        }
      });
      await stage.screenshot({ path: "temp/" + tab + width + ".png" });
      for (const logo of await logos.all()) {
        const box = await logo.boundingBox();
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 90, y - 30, { steps: 6 });
        await page.waitForTimeout(120);
        expect(await logo.boundingBox()).toEqual(box);
        await page.mouse.up();
      }
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(floating).toHaveCSS("animation-name", "none");
      expect(await frame.evaluate(el => getComputedStyle(el, "::before").animationName)).toBe("none");
      await page.emulateMedia({ reducedMotion: "no-preference" });
      console.log(width, tab, "ambient motion, no drag, reduced motion OK");
    }
    await page.close();
  }
} finally {
  await browser.close();
}
