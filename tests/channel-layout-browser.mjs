import {chromium,expect} from "@playwright/test";
import {resolve} from "node:path";
const b=await chromium.launch({channel:"chrome"});
try {
for(const width of [1024,1440,1920,820,390]){
  const p=await b.newPage({viewport:{width,height:830}});
  await p.route("**/*",async r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.startsWith("/api/")){
      if(path==="/api/announcement") await new Promise(done=>setTimeout(done,900));
      return r.fulfill({json:{announcement:{enabled:true,message:"布局测试",updatedAt:1},stock:{museOld:true},items:[]}});
    }
    return r.fulfill({path:resolve("out","."+path+(path.endsWith("/")?"index.html":""))}).catch(()=>r.abort());
  });
  await p.goto("http://127.0.0.1/account/");
  const result=await p.evaluate(async()=>{
    const $=q=>document.querySelector(q);
    const positions=()=>[".muse-switch",".muse-logo-composition",".muse-trust-line",".muse-checkout-card"].flatMap(q=>{
      const {x,y,width}=$(q).getBoundingClientRect();return [x,y,width];
    });
    const initial=positions();
    const origin=$(".muse-showcase article").getBoundingClientRect();
    if (innerWidth>=1024 && $(".muse-switch").getBoundingClientRect().bottom>initial[10]) throw Error("Header overlaps catalog");
    const baseHeight=$(".muse-checkout-card").getBoundingClientRect().height;
    let drift=0;
    let checkBottom=true;
    const sample=async ms=>{
      const end=performance.now()+ms;
      do {
        await new Promise(requestAnimationFrame);
        if(checkBottom && innerWidth>=1024)
          drift=Math.max(drift,Math.abs($(".muse-checkout-card").getBoundingClientRect().height-baseHeight));
        drift=Math.max(drift,...positions().map((v,i)=>Math.abs(v-initial[i])));}while(performance.now()<end);
    };
    await sample(1200);
    for(const id of ["gpt","gemini","mail","gmail","muse","gmail","mail","gpt","muse","gemini"]){
      $("#tab-"+id).click();await sample(80);
      if(innerWidth>=1024) {
        const card=$(".muse-showcase article").getBoundingClientRect();
        for(const key of ["x","y","width","height"]) {
          if(Math.abs(card[key]-origin[key])>.1) throw Error(id+" card "+key+" "+card[key]+" expected "+origin[key]);
        }
      }
    }
    await sample(520);
    const list=$(".muse-showcase"),panel=$(".muse-checkout-card");
    const first=list.querySelector("article");
    const logo=$(".gemini-floating-logo").getBoundingClientRect();
    if(innerWidth>=1024 && (logo.x<0 || logo.right>panel.getBoundingClientRect().x)) throw Error("Logo clipped");
    const sizes=[];
    for(let n=1;n<=4;n++){
      if(n>2)checkBottom=false;
      if(n>1)list.insertBefore(first.cloneNode(true),list.querySelector("details"));
      await sample(innerWidth >= 1024 ? 35 : 540);
      const cards=[...list.querySelectorAll("article")].map(c=>c.getBoundingClientRect());
      sizes.push([new Set(cards.map(c=>c.x)).size,panel.offsetHeight,cards.every(c=>c.bottom<=panel.getBoundingClientRect().bottom && c.right<=panel.getBoundingClientRect().right),cards[0].height===cards.at(1)?.height]);
    }
    return {initial,drift,sizes,overflow:document.documentElement.scrollWidth>innerWidth};
  });
  console.log(width,JSON.stringify(result));
  expect(result.overflow).toBe(false);
  if(width>=1024){
    expect(result.drift).toBeLessThan(.1);
    expect(result.sizes[2][1]).toBeGreaterThan(result.sizes[0][1]);
    expect(result.sizes.slice(1).every(s=>s[3])).toBe(true);
  }
  expect(result.sizes.every(s=>s[2])).toBe(true);
  expect(result.sizes.map(s=>s[0])).toEqual(width>=1024?[1,2,2,2]:[1,1,1,1]);
  await p.close();
}
}finally{await b.close()}
