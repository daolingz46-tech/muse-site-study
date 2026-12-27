"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { campaignLabel, reportedSources, type ReportedSource } from "@/lib/traffic";
import { formatMoney } from "./catalog";
import { storeApiUrl } from "./store-api";

type Source = {
  platform: string;
  channel: string;
  referrerHost: string;
  campaign: string;
  content: string;
  medium: string;
  evidence: string;
  landingPage: string;
  createdAt: number;
  agentName: string | null;
};
type Metrics = {
  visitors: number;
  orderingVisitors: number;
  payingVisitors: number;
  unidentified: number;
  pageViews: number | null;
  visits: number;
};
type SourceRow = Source & Metrics & {
  productVisits: number;
  orders: number;
  paidOrders: number;
  convertedVisits: number;
  revenueCents: number;
};
type Report = {
  summary?: Metrics & { returningVisitors: number };
  rows: SourceRow[];
  recent: Source[];
  reportedSources?: { source: ReportedSource; responses: number; paidOrders: number }[];
  unattributedOrders: number;
};

const channels: Record<string, string> = {
  search: "搜索", ai: "AI 推荐", social: "社交平台", wechat: "微信",
  campaign: "推广链接", external: "其他网站", unknown: "来源未知",
};
const evidence: Record<string, string> = { tag: "链接标记", referrer: "浏览器来源", unknown: "未提供来源" };

async function read<T>(path: string): Promise<T> {
  const response = await fetch(storeApiUrl(path), {
    credentials: "include", cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("来源统计读取失败，请刷新重试");
  return response.json();
}

function description(source: Source) {
  return [
    source.channel === "unknown" ? "直接或未识别来源" : source.platform, source.campaign && "活动 " + source.campaign,
    source.content && "素材 " + source.content, source.agentName && "代理 " + source.agentName,
  ].filter(Boolean).join(" · ");
}

export function OrderTraffic({ id }: { id: string }) {
  const [text, setText] = useState("");
  async function load() {
    try {
      const { source } = await read<{source: Source | null}>("/api/admin/traffic-order?id=" + encodeURIComponent(id));
      setText(source
        ? [description(source), evidence[source.evidence], "进入页面 " + source.landingPage].join(" · ")
        : "该订单未记录详细来源，无法反推访问渠道。");
    } catch { setText("读取失败，请重试"); }
  }
  return <div>
    <button className="wb-action" type="button" onClick={load}>查看订单来源</button>
    {text && <p role="status">{text}</p>}
  </div>;
}

const campaignFields = [
  { name: "source", label: "渠道", placeholder: "wechat" },
  { name: "medium", label: "推广方式", placeholder: "social" },
  { name: "campaign", label: "活动名称", placeholder: "例如 summer_sale" },
  { name: "content", label: "素材编号（可选）", placeholder: "例如 poster_01" },
  { name: "ref", label: "已有代理推广码（可选）", placeholder: "32 位推广码" },
] as const;

function CampaignLinkBuilder() {
  const [draft, setDraft] = useState({ source: "wechat", medium: "social", campaign: "", content: "", ref: "" });
  const [link, setLink] = useState("");
  const [qr, setQr] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFeedback("");
    setLink("");
    setQr("");
    const { source, medium, campaign, content, ref } = draft;
    if (!campaignLabel(source) || !campaignLabel(medium) || !campaignLabel(campaign) || (content && !campaignLabel(content))) {
      setFeedback("请填写渠道、推广方式和活动名称。渠道标记最多 64 字，支持中英文、数字、点、下划线和短横线。");
      return;
    }
    if (ref && !/^[a-f0-9]{32}$/.test(ref)) {
      setFeedback("请检查代理的 32 位推广码，或留空。");
      return;
    }
    const url = new URL("https://musetoken.store/");
    url.searchParams.set("utm_source", campaignLabel(source));
    url.searchParams.set("utm_medium", campaignLabel(medium));
    url.searchParams.set("utm_campaign", campaignLabel(campaign));
    if (content) url.searchParams.set("utm_content", campaignLabel(content));
    if (ref) url.searchParams.set("ref", ref);
    setLink(url.href);
    setBusy(true);
    try {
      const { default: QRCode } = await import("qrcode");
      setQr(await QRCode.toDataURL(url.href, { width: 280, margin: 4 }));
    } catch {
      setFeedback("链接已生成，二维码生成失败，请重试。");
    } finally { setBusy(false); }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setFeedback("推广链接已复制。");
    } catch { setFeedback("复制失败，请选中链接手动复制。"); }
  }

  return <details className="traffic-links">
    <summary>生成推广链接和二维码</summary>
    <p>为每个活动和海报分别填写标记。需要代理归属时，请附上该代理已有的推广码。请勿填入客户姓名、邮箱或口令。</p>
    <form onSubmit={generate}>
      <fieldset disabled={busy}>
        <legend className="sr-only">推广信息</legend>
        {campaignFields.map(({ name, label, placeholder }) => <label key={name}>
          {label}
          <input value={draft[name]} placeholder={placeholder} maxLength={64} autoComplete="off" spellCheck={false}
            onChange={event => {
              setDraft({ ...draft, [name]: event.target.value });
              setFeedback("");
              setLink("");
              setQr("");
            }}/>
        </label>)}
        <button type="submit" disabled={busy} className="wb-primary">{busy ? "正在生成…" : "生成链接和二维码"}</button>
      </fieldset>
    </form>
    {feedback && <p role="status">{feedback}</p>}
    {link && <div className="traffic-output">
      <div>
        <a href={link} target="_blank" rel="noreferrer">{link}</a>
        <button type="button" className="wb-action" onClick={copy}>复制链接</button>
      </div>
      {qr && <a href={qr} download="推广二维码.png">
        <Image unoptimized src={qr} alt="推广链接二维码，点击保存" width={280} height={280}/>
        <span>保存二维码</span>
      </a>}
    </div>}
  </details>;
}

const columns = ["来源／活动／素材", "独立访客", "访问次数", "看过商品", "下单数", "已核款", "下单率", "支付率", "访问成交率", "成交金额"];

function rate(count: number, visitors: number) {
  return visitors ? (count / visitors * 100).toFixed(1) + "%" : "—";
}

function VisitorSummary({ stats }: { stats: NonNullable<Report["summary"]> }) {
  const items = [
    ["独立访客 UV", stats.visitors],
    ["新访客", stats.visitors - stats.returningVisitors],
    ["老访客", stats.returningVisitors],
    ["访问次数", stats.visits],
    ["商品浏览量 PV", stats.pageViews ?? (stats.visits ? "—" : 0)],
    ["下单率", rate(stats.orderingVisitors, stats.visitors)],
    ["支付率", rate(stats.payingVisitors, stats.visitors)],
  ];
  return <>
    <dl className="traffic-metrics">
      {items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
    <p>所选期间内，同一浏览器只算一位访客。首次记录在期间内算新访客，之前来过算老访客。换浏览器或清除网站数据后会重新计数。</p>
    {stats.unidentified > 0 && <p>有 {stats.unidentified} 次访问缺少浏览器标识，仅计入访问和订单统计。独立访客和商品浏览量从功能启用后开始记录。</p>}
    <p>下单率和支付率分别按下单、已核款的独立访客占比计算。各渠道单独去重，同一访客可能出现在多个渠道。访问成交率按有核款的访问次数计算。</p>
  </>;
}

function TrafficReport({ data }: { data: Report }) {
  return <>
    {data.summary && <VisitorSummary stats={data.summary}/> }
    <p>所选期间有 {data.unattributedOrders} 笔订单未关联详细来源。最多显示 200 组，成交金额统计已核款且待交付或已完成的订单。</p>
    {data.rows.length ? <div className="traffic-breakdown">
      <table aria-label="各渠道访问与成交">
        <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
        <tbody>{data.rows.map((row, i) => <tr key={i}>
          <th scope="row">{description(row)}
            <small>{channels[row.channel] || row.channel} · {row.medium || "无方式标记"}</small>
          </th>
          {[row.visitors ?? "—", row.visits, row.productVisits, row.orders, row.paidOrders,
            rate(row.orderingVisitors, row.visitors), rate(row.payingVisitors, row.visitors),
            (row.visits ? (row.convertedVisits / row.visits * 100).toFixed(1) : "0") + "%",
            "¥" + formatMoney(row.revenueCents),
          ].map((value, index) => <td key={columns[index+1]} data-label={columns[index+1]}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div> : <p>所选期间还没有来源记录。</p>}
    <details>
      <summary>最近 50 条来源记录与依据</summary>
      {data.recent.length === 0 && <p>暂无来源记录。</p>}
      {data.recent.map((row, i) => <p key={i}>
        {new Date(row.createdAt).toLocaleString("zh-CN", {timeZone:"Asia/Shanghai"})} · {description(row)}
        {" · "}{evidence[row.evidence]} · {row.referrerHost || "未提供来源域名"} · {row.landingPage}
      </p>)}
      <p>链接标记反映推广渠道，实际分享平台可能不同。微信内打开仅代表浏览环境。统计不记录姓名、IP、完整来源网址或搜索词，不用于认定客户身份或计算佣金。</p>
    </details>
    <details className="wb-reported-sources">
      <summary>访客自报渠道 · 问卷记录</summary>
      <p>按回答时间汇总，同次访问的核款订单数可用于比较渠道表现。奖励请按原承诺核对处理。</p>
      {data.reportedSources?.length ? <table>
        <thead><tr><th scope="col">渠道</th><th scope="col">回答数</th><th scope="col">同次访问已核款订单</th></tr></thead>
        <tbody>{data.reportedSources.map(row => <tr key={row.source}>
          <th scope="row">{reportedSources.find(([key]) => key === row.source)?.[1] ?? row.source}</th>
          <td>{row.responses}</td><td>{row.paidOrders}</td>
        </tr>)}</tbody>
      </table> : <p>所选期间没有渠道回答。</p>}
    </details>
  </>;
}

export function TrafficPanel() {
  const [days, setDays] = useState(7);
  const [refresh, setRefresh] = useState(0);
  const [loading,setLoading]=useState(true);
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void read<Report>("/api/admin/traffic?days=" + days).then(report => {
      if (!active) return;
      if (!Array.isArray(report?.rows) || !Array.isArray(report.recent)) throw Error("来源统计数据不完整，请刷新重试。");
      setData(report);
      setError("");
    }).catch(cause => {
      if (active) {
        setError(cause instanceof Error ? cause.message : "来源统计读取失败，请刷新重试。");
      }
    }).finally(()=>{if(active)setLoading(false);});
    return () => { active = false; };
  }, [days, refresh]);

  return <section className="wb-visitors owner-traffic">
    <h2>访客来源与成交</h2>
    <p>按访问开始时间统计。30 分钟无活动、另开标签页或切换推广标记，都可能产生新访问。</p>
    <div className="traffic-period">
      <label>访问发生时间
        <select value={days} onChange={event => { setData(null); setError(""); setLoading(true); setDays(Number(event.target.value)); }}>
          <option value={1}>今天（北京时间）</option>
          {[7, 30, 90].map(value => <option key={value} value={value}>近{value}天</option>)}
        </select>
      </label>
      <button type="button" className="wb-action" disabled={loading} onClick={() => { setError("");setLoading(true); setRefresh(n => n + 1); }}>{loading?"正在更新…":"刷新来源统计"}</button>
    </div>
    {error && <p role="alert">{error}{data && " 下方为上次读取的数据。"}</p>}
    {data ? <TrafficReport data={data}/> : !error && <p role="status">正在读取…</p>}
    <CampaignLinkBuilder/>
  </section>;
}
