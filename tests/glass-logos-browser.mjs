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
    for (const tab of ["muse", "gpt", "mail", "gmail", "gemini"]) {
      await page.locator("#tab-" + tab).click();
      const stage = page.locator(".muse-product-stage.is-" + tab);
      const logos = stage.locator('.muse-logo-composition img');
      await expect(logos).toHaveCount(tab === "gemini" ? 2 : 1);
      if (tab === "gmail") await expect(logos).toHaveAttribute("src", /gmail-glass\.svg$/);
      await expect(stage.locator(".muse-trust-line")).toBeVisible();
      await logos.evaluateAll(images => Promise.all(images.map(img => img.decode())));
      const floating = stage.locator(".muse-logo-inner, .gemini-floating-logo");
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
