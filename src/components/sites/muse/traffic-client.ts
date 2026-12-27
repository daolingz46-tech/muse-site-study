import {campaignLabel, classifyTraffic, clickSource, trafficId, visitorPattern, type ReportedSource} from "../../../lib/traffic";
import {storeApiUrl} from "./store-url";

type Session={id:string;seen:number;created:number;entry:string;payload:Record<string,unknown>};
let current:Session|null=null;
let lastProduct="muse";
const key="muse-traffic-v2";

function browserVisitorId() {
  try {
    const key = "muse-visitor-v1";
    const saved = localStorage.getItem(key);
    if (saved && visitorPattern.test(saved)) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem(key,id);
    return id;
  } catch { return undefined; }
}

function session():Session {
  const now=Date.now();
  const params=new URLSearchParams(location.search);
  const referralCode=/^[a-f0-9]{32}$/.test(params.get("ref")||"") ? params.get("ref") : "";
  const tags={
    utmSource:campaignLabel(params.get("utm_source")),utmMedium:campaignLabel(params.get("utm_medium")),
    utmCampaign:campaignLabel(params.get("utm_campaign")),utmContent:campaignLabel(params.get("utm_content")),
    clickSource:clickSource(params),referralCode,
  };
  const entry=Object.values(tags).join("|");
  const untagged=Object.values(tags).every(value=>!value);
  const source=classifyTraffic({referrer:document.referrer,page:location.pathname});
  if (!current) {
    try {
      const old=JSON.parse(sessionStorage.getItem(key)||"null") as Session|null;
      const navigation=performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming|undefined;
      const resume=navigation?.type==="reload" || navigation?.type==="back_forward";
      const internal=document.referrer && new URL(document.referrer).origin===location.origin;
      // A fresh untagged arrival must not inherit a previous tab's campaign.
      if(old && typeof old.id==="string" && trafficId.test(old.id) && old.payload &&
        ((resume && old.entry===entry) || (internal && (untagged || old.entry===entry)))) current={...old,entry};
    } catch { /* Storage is optional. */ }
  }
  if (current && untagged) current.entry=entry;
  if(!current || current.entry!==entry || now-current.seen>=1800000 || now-current.created>=86400000) {
    const ua=navigator.userAgent.toLowerCase();
    current={id:crypto.randomUUID(),seen:now,created:now,entry,payload:{
      visitorId:browserVisitorId(),referrer:source.host ? "https://"+source.host : "",page:source.page,...tags,
      device:/ipad|tablet/.test(ua)?"tablet":/mobile|android|iphone/.test(ua)?"mobile":"desktop",
      wechat:/micromessenger/.test(ua),
    }};
  }
  current.seen=now;
  try {sessionStorage.setItem(key,JSON.stringify(current));}catch{/* No persistent storage. */}
  return current;
}

export function trackProduct(product:string, pageView = true) {
  lastProduct=product;
  if(typeof window==="undefined" || location.hostname!=="musetoken.store")return;
  try {
    const s=session();
    void fetch(storeApiUrl("/api/traffic"),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...s.payload,id:s.id,product,pageView}),keepalive:true,signal:AbortSignal.timeout(3000),
    }).catch(()=>{});
  } catch { /* Analytics must never block shopping. */ }
}

export async function reportVisitSource(reportedSource: ReportedSource) {
  const visit=session();
  const response=await fetch(storeApiUrl("/api/traffic"), {
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({...visit.payload,id:visit.id,reportedSource}),
    keepalive:true,signal:AbortSignal.timeout(5000),
  });
  if (!response.ok || (await response.json()).sourceRecorded !== true) throw new Error("来源保存失败，请重试");
}

// The order request never waits for a tracking request. If the original
// beacon is still in flight, the worker can link this visit after checkout.
export function checkoutTraffic() {
  if(typeof window==="undefined" || location.hostname!=="musetoken.store") return {};
  try {
    const s=session();
    return { trafficId:s.id,trafficContext:{...s.payload,product:lastProduct} };
  } catch { return {}; }
}
