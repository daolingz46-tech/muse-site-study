import { chromium, expect } from "@playwright/test";
import { build } from "esbuild";

// The survey checks the production hostname. Intercept every request before navigation.
const bundle = await build({
  stdin: {
    contents: `import {createRoot} from "react-dom/client";
      import {VisitSourceQuestion} from "./src/components/sites/muse/VisitSourceQuestion";
      createRoot(document.getElementById("root")).render(<VisitSourceQuestion />);`,
    loader: "tsx", resolveDir: process.cwd(),
  },
  jsx: "automatic", bundle: true, write: false,
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_STORE_API_BASE_URL": '""' },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 360, height: 760 } });
  const answers = [];
  await page.route("**/*", async route => {
    const req = route.request();
    if (req.isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: '<main id="root"></main>' });
    if (new URL(req.url()).pathname !== "/api/traffic") return route.abort();
    const source = req.postDataJSON().reportedSource;
    if (source) answers.push(source);
    return route.fulfill({ json: { sourceRecorded: answers.length > 1 } });
  });
  await page.goto("https://musetoken.store/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const survey = page.getByRole("region", { name: "首次访问来源" });
  await expect(survey).toContainText("选填，不影响下单");
  await expect(survey).not.toContainText(/领取|赠送|获赠/);
  await survey.getByRole("button").click();
  const choice = survey.locator("#muse-source-options button").first();
  await choice.click();
  await expect(survey.getByRole("status")).toBeVisible();
  await choice.click();
  await expect(survey).toHaveCount(0);
  expect(answers).toHaveLength(2);
  expect(answers[1]).toBe(answers[0]);
  console.log("Survey copy, retry and dismissal passed");
} finally {
  await browser.close();
}
