import { chromium } from "@playwright/test";
import { readFile, writeFile, mkdir } from "node:fs/promises";

// Bake the bevel and reflections once. The storefront only loads a static WebP.
const root = "public/sites/muse";
await mkdir(root + "/glass", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  for (const [name, bevel, depth] of [
    ["muse-logo", 33, 28], ["openai-mark", 15, 15], ["mail-com", 5, 6],
    ["gmail-mark", 34, 23], ["gemini", 30, 22], ["antigravity", 24, 20],
  ]) {
    const png = name === "gmail-mark";
    const data = await readFile(root + "/" + name + (png ? ".png" : ".svg"));
    const url = "data:image/" + (png ? "png" : "svg+xml") + ";base64," + data.toString("base64");
    const result = await page.evaluate(async ({ url, name, bevel, depth }) => {
      const size = 1024;
      function surface() {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        return canvas.getContext("2d", { willReadFrequently: true });
      }
      const base = surface(), face = surface(), render = surface();
      const img = new Image();
      img.src = url;
      await img.decode();
      const height = 934 * img.naturalHeight / img.naturalWidth;
      base.drawImage(img, 38, 500 - height / 2, 934, height);
      const pixels = base.getImageData(0, 0, size, size);
      const raw = pixels.data;
      for (let i = 3; i < raw.length; i += 4) raw[i] = raw[i] > 127 ? 255 : 0;
      base.putImageData(pixels, 0, 0);
      function profile(radius) {
        const ctx = surface();
        ctx.filter = "blur(" + radius + "px)";
        ctx.drawImage(base.canvas, 0, 0);
        return ctx.getImageData(0, 0, size, size).data;
      }
      const wide = profile(bevel), tight = profile(Math.max(2, bevel * .23));
      const ink = name === "openai-mark";
      const color = ink ? [8, 24, 33] : name === "mail-com" ? [6, 77, 166] : null;
      const bell = t => Math.exp(-t * t);
      const clamp = t => Math.min(1, Math.max(0, t));
      const side = render.createImageData(size, size);
      for (let i = 0; i < raw.length; i += 4) {
        if (!raw[i + 3]) continue;
        const u = (i / 4 % size) / size, v = Math.floor(i / 4 / size) / size;
        const a = i + 3;
        // Surface normals from two radii give a rounded body and a polished rim.
        function slope(step) {
          const delta = Math.max(1, Math.round(bevel * .17));
          step *= delta;
          return ((wide[a-step]-wide[a+step]) * bevel +
            (tight[a-step]-tight[a+step]) * bevel * .12) / (200 * delta);
        }
        const x = slope(4), y = slope(4 * size);
        const light = -.48*x - .88*y;
        const edge = clamp((1 - wide[a]/255)*2);
        const rim = clamp((1 - tight[a]/255)*2);
        const arc = v + .21*u - .23*(u-.5)**2 + .13*y + .05*x;
        // Broad studio reflections with a soft ceiling keep the brand colour visible.
        const reflection = .10*clamp((.54-arc)*6) + .075*bell((arc-.48)/.078)
          + .085*bell((u+.45*v+.16*x-.48)/.14);
        const glint = .38*bell((light-.69)/.24) + .22*bell((light+.87)/.23)
          + .16*bell((x-.94)/.21) + .22*rim**2;
        const sheen = (ink ? .42 : .62) * (1 - Math.exp(-1.6*(reflection + glint)));
        const shade = 1 - .24*edge + .10*light + .065*v;
        for (let c = 0; c < 3; c++) {
          const tint = color ? color[c] : raw[i+c];
          side.data[i+c] = tint*.68 + [0, 10, 25][c];
          const glass = tint*shade + [0, 14, 24][c]*edge;
          raw[i+c] = glass*(1-sheen) + sheen*[208, 239, 255][c];
        }
        side.data[a] = 255;
      }
      face.putImageData(side, 0, 0);
      for (let d = depth; d > 0; d--) {
        render.filter = "brightness(" + (.86 + .48*bell((d/depth-.72)/.31)) + ")";
        render.drawImage(face.canvas, Math.round(d*.44), d);
      }
      render.filter = "none";
      face.putImageData(pixels, 0, 0);
      render.drawImage(face.canvas, 0, 0);
      const output = document.createElement("canvas");
      output.width = output.height = name === "gemini" || name === "antigravity" ? 320 : 768;
      const ctx = output.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(render.canvas, 0, 0, output.width, output.height);
      return output.toDataURL("image/webp", .96).split(",")[1];
    }, { url, name, bevel, depth });
    await writeFile(root + "/glass/" + name + ".webp", Buffer.from(result, "base64"));
  }
} finally {
  await browser.close();
}
