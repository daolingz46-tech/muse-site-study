import {chromium,expect} from "@playwright/test";
import {resolve,sep} from "node:path";
const browser=await chromium.launch({channel:"chrome"});
try {
  for (const width of [1440,390]) {
    const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390});
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=="127.0.0.1" || url.pathname.startsWith("/api/")) return route.fulfill({json:{}});
      const path=resolve("out","."+url.pathname+(url.pathname.endsWith("/")?"index.html":""));
      if(!path.startsWith(resolve("out")+sep)) return route.abort();
      return route.fulfill({path}).catch(()=>route.abort());
    });
    await page.goto("http://127.0.0.1/");
    for (const tab of ["muse","gpt","gmail","mail","gemini"]) {
      await page.locator("#tab-"+tab).click({timeout:4000});
      await page.waitForTimeout(550);
      const logos=page.locator(".elastic-logo");
      await expect(logos).toHaveCount(tab==="gemini"?2:1);
      for(const logo of await logos.all()){
        const face=logo.locator("i");
        const box=await logo.boundingBox();
        const x=box.x+box.width/2,y=box.y+box.height/2;
        await page.mouse.move(x,y);
        await page.waitForTimeout(130);
        await expect(face).toHaveCSS("transform",/matrix/,{timeout:1200});
        await page.mouse.down();
        await page.mouse.move(x+160,y-40,{steps:6});
        await page.waitForTimeout(120);
        const shift=await face.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41);
        expect(shift).toBeGreaterThan(12);
        await page.mouse.up();
        await expect(face).toHaveCSS("transform","none",{timeout:2300});
        console.log(width,tab,Math.round(shift));
      }
    }
    if (width===390) {
      const cdp=await page.context().newCDPSession(page);
      const logo=page.locator(".elastic-logo").first();
      const box=await logo.boundingBox();
      const x=box.x+box.width/2,y=box.y+box.height/2;
      const touch=(type,dx=0,dy=0)=>cdp.send("Input.dispatchTouchEvent",{
        type,touchPoints:type==="touchEnd"?[]:[{x:x+dx,y:y+dy}]
      });
      await touch("touchStart");
      await touch("touchMove",75);
      await page.waitForTimeout(160);
      expect(await logo.locator("i").evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41)).toBeGreaterThan(10);
      await touch("touchEnd");
      await expect(logo.locator("i")).toHaveCSS("transform","none");
      await logo.evaluate(el=>el.addEventListener("pointercancel",()=>el.dataset.cancelled="yes",{once:true}));
      await touch("touchStart");
      await touch("touchMove",0,-70);
      await touch("touchMove",0,-95);
      await touch("touchEnd");
      await expect(logo).toHaveAttribute("data-cancelled","yes");
    }
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.locator(".elastic-logo").first().hover();
    await expect(page.locator(".elastic-logo i").first()).toHaveCSS("transform","none");
    await page.close();
  }
}finally{await browser.close()}
