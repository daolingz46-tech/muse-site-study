export const reportedSources = [
  ["xiaohongshu", "小红书"],
  ["douyin", "抖音"],
  ["wechat", "微信群 / 朋友圈"],
  ["wechat_channels", "微信视频号"],
  ["wechat_official", "微信公众号"],
  ["bilibili", "B 站"],
  ["twitter", "推特（X）"],
  ["search", "搜索引擎"],
  ["ai", "AI 推荐"],
  ["friend", "朋友推荐"],
  ["other", "其他渠道"],
  ["unsure", "记不清了"],
] as const;

export type ReportedSource = (typeof reportedSources)[number][0];

export function isReportedSource(value: unknown): value is ReportedSource {
  return reportedSources.some(([source]) => source === value);
}

// A generic marketing tag is not a survey answer. In particular, "wechat"
// alone does not establish which group, feed or account led to the visit.
const platformLabels = new Map<string,string>([
  ["chatgpt.com","ChatGPT"],["chat.openai.com","ChatGPT"],["chatgpt","ChatGPT"],
  ["copilot.microsoft.com","Microsoft Copilot"],["copilot.com","Microsoft Copilot"],["copilot","Microsoft Copilot"],
  ["bing.com","Bing"],["bing","Bing"],["google.com","Google"],["google","Google"],
  ["wechat","微信"],["weixin","微信"],["wechat_official","微信公众号"],["wechat_channels","微信视频号"],
  ["bilibili","哔哩哔哩"],["douyin","抖音"],["xiaohongshu","小红书"],["xhs","小红书"],["twitter","推特（X）"],
]);
export function platformLabel(name: string) {
  return platformLabels.get(name.toLowerCase()) ?? name;
}
export const trafficEvidence: Record<string,string> = {
  tag:"链接标记", click:"广告平台标记", referrer:"浏览器来源", unknown:"未提供来源",
};

export const visitorPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const trafficId = /^[a-f0-9-]{36}$/i;
export function campaignLabel(value: unknown): string {
  if (typeof value !== "string" || !/^[\p{L}\p{N}_.-]{1,64}$/u.test(value)) return "";
  // Marketing labels, never credentials, phone numbers or generated identifiers.
  if (/\d{10,}|[a-f\d]{24}|^[a-z\d_-]{32,}$|^(?:bearer|direct_|sk-|token[._-])/i.test(value)) return "";
  return value.toLowerCase();
}
export function clickSource(params: URLSearchParams) {
  // Do not retain or transmit platform click identifiers.
  return params.get("msclkid") ? "bing" : params.get("gclid") ? "google" :
    params.get("ttclid") ? "tiktok" : "";
}

const domains: [string,string,string][] = [
  ["copilot.microsoft.com","Microsoft Copilot","ai"],["copilot.com","Microsoft Copilot","ai"],
  ["kimi.com","Kimi","ai"],["kimi.moonshot.cn","Kimi","ai"],["yuanbao.tencent.com","腾讯元宝","ai"],
  ["grok.com","Grok","ai"],["qianwen.com","千问","ai"],["qwen.ai","Qwen","ai"],["poe.com","Poe","ai"],
  ["duckduckgo.com","DuckDuckGo","search"],["sm.cn","神马搜索","search"],["quark.cn","夸克","search"],
  ["reddit.com","Reddit","social"],["facebook.com","Facebook","social"],["instagram.com","Instagram","social"],
  ["t.me","Telegram","social"],["telegram.org","Telegram","social"],["tiktok.com","TikTok","social"],
  ["b23.tv","哔哩哔哩","social"],["kuaishou.com","快手","social"],["weixin.qq.com","微信","wechat"],
  ["qq.com","腾讯","social"],["tieba.baidu.com","百度贴吧","social"],["juejin.cn","掘金","social"],
  ["x.com","推特（X）","social"],["twitter.com","推特（X）","social"],["t.co","推特（X）","social"],
  ["google.com","Google","search"],["google.com.hk","Google","search"],["baidu.com","百度","search"],["bing.com","Bing","search"],["sogou.com","搜狗","search"],["so.com","360 搜索","search"],
  ["chatgpt.com","ChatGPT","ai"],["chat.openai.com","ChatGPT","ai"],["perplexity.ai","Perplexity","ai"],["gemini.google.com","Gemini","ai"],["claude.ai","Claude","ai"],["deepseek.com","DeepSeek","ai"],["doubao.com","豆包","ai"],
  ["xiaohongshu.com","小红书","social"],["xhslink.com","小红书","social"],["douyin.com","抖音","social"],["weibo.com","微博","social"],["zhihu.com","知乎","social"],["bilibili.com","哔哩哔哩","social"],["mp.weixin.qq.com","微信公众号","wechat"],
];
// Match a specific service such as mp.weixin.qq.com before its parent domain.
domains.sort((a,b)=>b[0].length-a[0].length);
export function classifyTraffic(input: Record<string,unknown>) {
  let host="";
  try { const url=new URL(String(input.referrer || "")); if (["https:","http:"].includes(url.protocol) && !url.username && !url.password && url.hostname.length<=253) host=url.hostname.toLowerCase(); } catch { /* Missing referrer is unknown. */ }
  if (host === "musetoken.store" || host.endsWith(".musetoken.store") ||
      !host.includes(".") || /(^|\.)\d+\.\d+\.\d+\.\d+$|[a-f\d]{24}|\d{8,}|\.local$|\.internal$/.test(host)) host="";
  const source=campaignLabel(input.utmSource),medium=campaignLabel(input.utmMedium),campaign=campaignLabel(input.utmCampaign),content=campaignLabel(input.utmContent);
  const match=domains.find(([domain])=>host===domain || host.endsWith(`.${domain}`));
  const click=input.clickSource==="bing" ? "Bing Ads" : input.clickSource==="google" ? "Google Ads" :
    input.clickSource==="tiktok" ? "TikTok Ads" : "";
  const channel=source ? "campaign" : click ? "ads" : match?.[2] || (host ? "external" : "unknown");
  const platform=source || click || match?.[1] || host || "来源未知";
  const page=typeof input.page==="string" && /^\/(?:muse|account|gpt|gmail|mail|claude|gemini(?:-antigravity)?|token|partner|guides\/(?:muse-account|muse-token|order-help|partners))?\/?$/.test(input.page) ? input.page : "/";
  return {channel,platform,host,medium,campaign,content,page,evidence:source ? "tag" : click ? "click" : host ? "referrer" : "unknown",device:["mobile","tablet","desktop"].includes(String(input.device)) ? String(input.device) : "desktop",wechat:input.wechat===true ? 1 : 0};
}
