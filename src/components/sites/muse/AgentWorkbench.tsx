"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import Image from "next/image";
import {
  ArrowRight, Bell, Check, ChevronDown, CircleCheck, Clock3, Copy, Download, Eye, EyeOff,
  FileImage, HandCoins, Link2, LogOut, MessageCircle, ReceiptText, RefreshCw, Search,
  ShieldCheck, Smartphone, Store, Tags, UploadCloud, Wallet,
} from "lucide-react";
import { storeApiUrl } from "./store-api";
import "./agent-workbench.css";

type Agent = { id: string; name: string; referralCode: string };
type AgentOrder = { code: string; title: string; status: string; createdAt: number; commissionCents: number | null; ruleVersion: number; commissionState: string };
type Balance = { availableCents: number; pendingCents: number; reservedCents: number; paidCents: number; debtCents:number; reserveShortfallCents:number; hasHold:boolean };
type Withdrawal = { id: string; amountCents: number; status: string; requestedAt: number; dueAt: number | null };
type PendingWithdrawal = { requestId: string; amountCents: number; uncertain: boolean; payoutCodeId: string };
const statusNames: Record<string, string> = { pending: "待付款", reported: "待核款", processing: "处理中", complete: "已完成", expired: "已过期", cancelled: "已取消" };

class AgentRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
function errorMessage(cause: unknown): string {
  return cause instanceof AgentRequestError && cause.status === 429 ? "暂时无法处理，请稍后再试。" : cause instanceof TypeError ? "无法连接工作台，请检查网络后重试。" : cause instanceof Error ? cause.message : "操作失败，请稍后重试";
}
async function agentRequest(path: string, body?: object): Promise<unknown> {
  const response = await fetch(storeApiUrl(path), {
    method: body ? "POST" : "GET", credentials: "include", cache: "no-store", signal: AbortSignal.timeout(15000),
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = result && typeof result === "object" && "message" in result && typeof result.message === "string" ? result.message : "请求失败，请稍后重试";
    throw new AgentRequestError(message, response.status);
  }
  return result;
}

function readAgent(value: unknown): Agent {
  if (!value || typeof value !== "object" || !("id" in value) || typeof value.id !== "string" || !("name" in value) || typeof value.name !== "string" || !("referralCode" in value) || typeof value.referralCode !== "string" || !/^[a-f0-9]{32}$/.test(value.referralCode)) throw new Error("代理资料读取失败，请稍后重试");
  return { id: value.id, name: value.name, referralCode: value.referralCode };
}
function readOrders(value: unknown, agentId: string): AgentOrder[] {
  if (!value || typeof value !== "object" || !("agentId" in value) || value.agentId !== agentId || !("orders" in value) || !Array.isArray(value.orders)) throw new Error("代理账号状态已变化，请重新登录");
  if (!value.orders.every(order => order && typeof order.code === "string" && typeof order.title === "string" && typeof order.status === "string" && Number.isFinite(order.createdAt) && (order.commissionCents === null || (Number.isSafeInteger(order.commissionCents) && order.commissionCents >= 0)) && Number.isSafeInteger(order.ruleVersion) && order.ruleVersion >= 0 && typeof order.commissionState === "string")) throw new Error("订单数据异常，请联系店主");
  return value.orders as AgentOrder[];
}
function readBalance(value: unknown, agentId: string): Balance {
  if (!value || typeof value !== "object" || !("agentId" in value) || value.agentId !== agentId) throw new Error("余额读取失败，请重新登录");
  const data = value as Record<string, unknown>;
  if (typeof data.hasHold !== "boolean" || !["availableCents", "pendingCents", "reservedCents", "paidCents", "debtCents", "reserveShortfallCents"].every(key => Number.isSafeInteger(data[key]) && Number(data[key]) >= 0)) throw new Error("余额数据异常，请联系店主");
  return data as Balance;
}
function readWithdrawals(value: unknown, agentId: string): Withdrawal[] {
  if (!value || typeof value !== "object" || !("agentId" in value) || value.agentId !== agentId || !("withdrawals" in value) || !Array.isArray(value.withdrawals)) throw new Error("提现记录读取失败，请重新登录");
  if (!value.withdrawals.every(w => w && typeof w.id === "string" && Number.isSafeInteger(w.amountCents) && w.amountCents > 0 && typeof w.status === "string" && Number.isFinite(w.requestedAt) && (w.dueAt == null || Number.isFinite(w.dueAt)))) throw new Error("提现记录异常，请联系店主");
  return value.withdrawals as Withdrawal[];
}
function money(cents: number) { return `¥${(cents / 100).toFixed(2)}`; }
function displayDate(value: number) { return new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false }); }
function withdrawalKey(agentId: string) { return `agent-withdrawal-${agentId}`; }
function recoverWithdrawal(agentId: string): PendingWithdrawal | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(withdrawalKey(agentId)) || "null");
    if (!value || typeof value !== "object" || !("requestId" in value) || typeof value.requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(value.requestId) || !("amountCents" in value) || !Number.isSafeInteger(value.amountCents) || Number(value.amountCents) <= 0 || !("uncertain" in value) || typeof value.uncertain !== "boolean" || !("payoutCodeId" in value) || typeof value.payoutCodeId !== "string") return null;
    return value as PendingWithdrawal;
  } catch { return null; }
}
const withdrawalStatus: Record<string, string> = { pending: "待店主审核", approved: "已批准，等待人工打款", paying: "打款处理中", paid: "已打款", rejected: "已拒绝", unknown: "待店主核实" };


type AgentPrice = { rateBps?: number; productKey: string; name: string; priceCents: number; category: string; commissionCents: number | null };

function PushGuide() {
  return <details className="agent-push-guide">
    <summary><Smartphone size={16}/>手机推送设置教程 <ChevronDown size={16}/></summary>
    <div className="agent-push-guide-content">
      <section>
        <h2>iPhone / iPad</h2>
        <ol>
          <li>请使用 iOS 或 iPadOS 16.4 及以上版本，在 Safari 打开代理工作台。</li>
          <li>点「分享」，选择「添加到主屏幕」，再从主屏幕打开工作台并登录。</li>
          <li>点「开启手机推送」，允许系统通知。点「测试手机推送」检查是否收到通知。</li>
        </ol>
        <p>若未收到，请检查「设置 → 通知 → 代理工作台」、专注模式和网络。</p>
      </section>
      <section>
        <h2>安卓手机</h2>
        <ol>
          <li>用 Chrome 打开代理工作台并登录。</li>
          <li>点「开启手机推送」，允许系统通知，再点「测试手机推送」。</li>
          <li>如需桌面入口，在浏览器菜单中选择「添加到主屏幕」或「安装应用」。</li>
        </ol>
        <p>若未收到，请检查「设置 → 网站设置 → 通知」、手机通知权限和网络。</p>
      </section>
      <p>只提醒通过你的推广链接产生的新订单。退出账号会关闭当前设备的订阅，下次登录后请重新开启。</p>
    </div>
  </details>;
}

function Promotion({ link }: { link: string }) {
  const [posterStyle, setPosterStyle] = useState<"blue" | "green">("blue");
  const [poster, setPoster] = useState("");
  const [posterFailed, setPosterFailed] = useState(false);
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    let active = true;
    async function makePoster() {
      const qr = document.createElement("canvas");
      await QRCode.toCanvas(qr, link, { width: 460, margin: 3, errorCorrectionLevel: "M" });
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 900;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("缺少画布支持");
      ctx.fillStyle = posterStyle === "blue" ? "#204fc3" : "#12674d";
      ctx.fillRect(0, 0, 720, 900);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.font = "bold 58px sans-serif";
      ctx.fillText("卡密大王", 360, 125);
      ctx.font = "30px sans-serif";
      ctx.fillText("扫码访问专属推广商店", 360, 190);
      ctx.fillRect(110, 245, 500, 500);
      ctx.drawImage(qr, 130, 265);
      ctx.font = "28px sans-serif";
      ctx.fillText("长按保存图片 · 扫码进入", 360, 815);
      if (active) setPoster(canvas.toDataURL("image/png"));
    }
    void makePoster().catch(() => { if (active) setPosterFailed(true); });
    return () => { active = false; };
  }, [link, posterStyle]);
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setFeedback("推广链接已复制"); }
    catch { setFeedback("复制失败，请手动选中推广链接复制"); }
  }
  return <section className="agent-card agent-share" id="agent-share">
    <div>
      <h2><Link2/>推广链接</h2>
      <p className="agent-hint">客户通过专属链接或二维码进店下单，订单会记在你名下。以后直接访问商店下单按自然流量处理。</p>
      <div className="agent-link-row">
        <input id="agent-link" aria-label="你的推广链接" readOnly value={link} onFocus={event => event.currentTarget.select()}/>
        <button className="agent-primary" type="button" onClick={() => void copyLink()}><Copy/>复制链接</button>
      </div>
      {feedback && <p className="agent-feedback" role="status">{feedback}</p>}
    </div>
    <div className="agent-poster-block">
      {poster && <Image unoptimized className="agent-poster" width={144} height={180} src={poster} alt="你的专属推广二维码"/>}
      <div>
        <h3>推广二维码</h3>
        <div className="agent-poster-buttons">
          {(["blue", "green"] as const).map(style => <button key={style} type="button" className="agent-secondary"
            aria-pressed={posterStyle === style} onClick={() => {
              if (posterStyle !== style) { setPoster(""); setPosterFailed(false); setPosterStyle(style); }
            }}>{style === "blue" ? "蓝色" : "绿色"}</button>)}
        </div>
        {poster ? <a className="agent-secondary" href={poster} download="推广二维码.png"><Download/>保存推广图片</a> :
          <p className="agent-hint">{posterFailed ? "二维码生成失败，请使用推广链接。" : "正在生成图片…"}</p>}
        <p className="agent-hint">手机可长按图片保存</p>
      </div>
    </div>
  </section>;
}

function AgentCatalog() {
  const [prices, setPrices] = useState<AgentPrice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await agentRequest("/api/agent/prices") as { items: AgentPrice[] };
        if (!Array.isArray(data?.items)) throw new Error("缺少商品信息");
        if (active) { setPrices(data.items); setFailed(false); }
      } catch { if (active) setFailed(true); }
    };
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = window.setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const matching = prices?.filter(item => (item.category + " " + item.name).toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const groups = new Map<string, AgentPrice[]>();
  for (const item of matching) {
    const group = groups.get(item.category);
    if (group) group.push(item);
    else groups.set(item.category, [item]);
  }
  return <section className="agent-card" id="agent-catalog">
    <div className="agent-card-heading">
      <h2><Tags/>商品价格与佣金</h2>
      <label className="agent-search"><Search/><input type="search" aria-label="搜索推广商品" value={query} onChange={event => setQuery(event.target.value)} placeholder="输入商品名或分类"/></label>
    </div>
    <p className="agent-hint">毛利分佣按整单成交额扣除实际采购成本后计算，亏损不计佣金。比例以下单时为准，成本待核实时暂不结算。</p>
    {failed && <p className="agent-error" role="alert">暂时无法更新商品信息，系统将自动重试。</p>}
    {!prices && !failed && <p role="status">正在读取商品…</p>}
    {prices && !matching.length && <div className="agent-empty">{prices.length ? "没有匹配的商品" : "暂无推广商品"}</div>}
    {[...groups].map(([category, items]) => <div className="agent-category" key={category}>
      <h3>{category}</h3>
      <div className="agent-price-grid">{items.map(item => <article key={item.productKey}>
        <strong>{item.name}</strong>
        <span>售价 {money(item.priceCents)}</span>
        <span>{item.rateBps != null ? <>毛利分佣 <b>{item.rateBps / 100}%</b></> : <>每单佣金 <b>{item.commissionCents === null ? "店主尚未设置" : money(item.commissionCents)}</b></>}</span>
      </article>)}</div>
    </div>)}
  </section>;
}

function commissionLabel(order: AgentOrder) {
  if (order.ruleVersion === 0) return "未配置佣金";
  if (order.commissionState === "review") return "佣金待店主核查";
  if (order.commissionState === "hold") return "佣金已冻结";
  if (order.commissionState === "refunded") return "佣金已冲正";
  if (order.commissionCents === null) return "成本待核实，暂不结算";
  const stage = order.commissionState === "pending" ? "待结算（T+1）" : order.commissionState === "matured" ? "已到结算日" : "等待核款及交付";
  return stage + " · 佣金 " + money(order.commissionCents);
}

function OrderHistory({ orders }: { orders: AgentOrder[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [limit, setLimit] = useState(8);
  const matches = orders.filter(item =>
    (!status || item.status === status) && (item.code + " " + item.title).toLowerCase().includes(query.trim().toLowerCase())
  );
  return <section className="agent-card" id="agent-orders">
    <div className="agent-card-heading">
      <h2><ReceiptText/>最近订单 <small>{matches.length} 笔</small></h2>
      <div className="agent-filters">
        <label className="agent-search"><Search/><input type="search" aria-label="搜索推广订单" placeholder="订单码或商品名称"
          value={query} onChange={event => { setQuery(event.target.value); setLimit(8); }}/></label>
        <select aria-label="订单状态" value={status} onChange={event => { setStatus(event.target.value); setLimit(8); }}>
          <option value="">全部状态</option>
          {Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    </div>
    <p className="agent-hint">最多显示最近 100 笔订单。佣金以结算概览中的到账情况为准。</p>
    {!matches.length ? <div className="agent-empty">{orders.length ? "没有匹配的订单，请调整筛选条件" : "暂无推广订单"}</div> :
      <div className="agent-orders">{matches.slice(0, limit).map((order, index) => <article className="agent-order" key={order.code + "-" + order.createdAt + "-" + index}>
        <div><strong>{order.title}</strong><p>订单码 {order.code} · {displayDate(order.createdAt)}</p></div>
        <div className="agent-order-end">
          <span className="agent-status" data-status={order.status}>{statusNames[order.status] || "状态待确认"}</span>
          <span>{commissionLabel(order)}</span>
        </div>
      </article>)}</div>}
    {limit < matches.length && <button className="agent-secondary agent-more" type="button" onClick={() => setLimit(limit + 12)}>显示更多订单<ChevronDown/></button>}
  </section>;
}

function BalanceOverview({ balance }: { balance: Balance }) {
  return <section className="agent-card agent-overview" aria-labelledby="agent-balance-heading">
    <div className="agent-card-heading">
      <h2 id="agent-balance-heading"><Wallet/>结算概览</h2>
      <a className="agent-primary" href="#agent-settlement">提现与记录<ArrowRight/></a>
    </div>
    <div className="agent-balances">
      <div><span><Wallet/>可申请提现</span><strong>{money(balance.availableCents)}</strong></div>
      <div><span><Clock3/>待结算</span><strong>{money(balance.pendingCents)}</strong></div>
      <div><span><HandCoins/>提现处理中</span><strong>{money(balance.reservedCents)}</strong></div>
      <div><span><CircleCheck/>已打款</span><strong>{money(balance.paidCents)}</strong></div>
    </div>
    {!balance.hasHold && (balance.debtCents > 0 || balance.reserveShortfallCents > 0) && <p className="agent-error">佣金调整后{balance.debtCents > 0 ? `存在 ${money(balance.debtCents)} 待抵扣金额` : "提现预留款需要核查"}，请联系店主。</p>}
    {balance.hasHold && <p className="agent-error">佣金正在核查，暂不可申请提现，请联系店主。</p>}
    <p className="agent-hint">订单确认收款并交付后，次日结算。店主批准提现后，次日安排人工打款。均按北京时间计算。</p>
  </section>;
}
export function AgentWorkbench() {
  const [agent, setAgent] = useState<Agent | null>(null);
  const [orders, setOrders] = useState<AgentOrder[]>([]);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [balance, setBalance] = useState<Balance | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [payoutMethod,setPayoutMethod]=useState<"alipay"|"wechat">("alipay"), [payoutImage,setPayoutImage]=useState<File|null>(null);
  const [pushEndpoint,setPushEndpoint]=useState("");
  const [pushBusy,setPushBusy]=useState(false);
  const [pushMessage,setPushMessage]=useState<{text:string;error:boolean}|null>(null);
  useEffect(()=>{if(!agent || !("serviceWorker" in navigator))return;let active=true;void navigator.serviceWorker.getRegistration("/agent/").then(r=>r?.pushManager.getSubscription()).then(sub=>{if(active && sub){setPushEndpoint(sub.endpoint);void agentRequest("/api/agent/push-subscribe",{subscription:sub.toJSON()}).catch(()=>{});}});return()=>{active=false;};},[agent]);
  async function enablePush(){
    if(pushBusy)return;setPushBusy(true);setPushMessage(null);
    try {
      if(pushEndpoint){await agentRequest("/api/agent/push-test",{endpoint:pushEndpoint});setPushMessage({text:"测试推送已提交，请查看手机通知。",error:false});return;}
      if(window.location.origin!=="https://musetoken.store" || !("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification==="undefined")throw new Error("iPhone 请使用 Safari 添加代理工作台到主屏幕，再从桌面打开并开启通知。");
      const permission=await Notification.requestPermission();if(permission!=="granted")throw new Error("请在手机设置中允许代理工作台发送通知。");
      const data=await agentRequest("/api/agent/push-key") as {publicKey:string};
      const bytes=Uint8Array.from(atob(data.publicKey.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-data.publicKey.length%4)%4)),c=>c.charCodeAt(0));
      const reg=await navigator.serviceWorker.register("/agent/sw.js",{scope:"/agent/"});const sub=await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
      await agentRequest("/api/agent/push-subscribe",{subscription:sub.toJSON()});setPushEndpoint(sub.endpoint);setPushMessage({text:"手机推送已开启，有新代理订单时会提醒。",error:false});
    }catch(cause){setPushMessage({text:errorMessage(cause),error:true});}finally{setPushBusy(false);}
  }
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [pendingWithdrawal, setPendingWithdrawal] = useState<PendingWithdrawal | null>(null);
  const withdrawalInFlight = useRef(false);
  const payoutFile = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const [agentResult, ordersResult, balanceResult, withdrawalsResult] = await Promise.all([agentRequest("/api/agent/me"), agentRequest("/api/agent/orders"), agentRequest("/api/agent/balance"), agentRequest("/api/agent/withdrawals")]);
      const current = readAgent(agentResult), nextOrders = readOrders(ordersResult, current.id), nextBalance = readBalance(balanceResult, current.id), nextWithdrawals = readWithdrawals(withdrawalsResult, current.id);
      setAgent(current);
      setOrders(nextOrders);
      setBalance(nextBalance); setWithdrawals(nextWithdrawals);
      setPendingWithdrawal(recoverWithdrawal(current.id));
    } catch (cause) { setAgent(null); setPayoutImage(null); setWithdrawalAmount(""); setPushMessage(null); setOrders([]); setBalance(null); setWithdrawals([]); setPendingWithdrawal(null); throw cause; }
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [agentResult, ordersResult, balanceResult, withdrawalsResult] = await Promise.all([agentRequest("/api/agent/me"), agentRequest("/api/agent/orders"), agentRequest("/api/agent/balance"), agentRequest("/api/agent/withdrawals")]);
        const current = readAgent(agentResult), nextOrders = readOrders(ordersResult, current.id);
        const nextBalance = readBalance(balanceResult, current.id), nextWithdrawals = readWithdrawals(withdrawalsResult, current.id);
        if (active) { setAgent(current); setOrders(nextOrders); setBalance(nextBalance); setWithdrawals(nextWithdrawals); setPendingWithdrawal(recoverWithdrawal(current.id)); }
      } catch (cause) {
        if (active && !(cause instanceof AgentRequestError && cause.status === 401)) setError(errorMessage(cause));
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      await agentRequest("/api/agent/login", { code: code.trim(), password });
      setPassword("");
      setShowPassword(false);
      await refresh();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function logout() {
    if (busy) return;
    setBusy(true); setError("");
    try { if(pushEndpoint){await agentRequest("/api/agent/push-unsubscribe",{endpoint:pushEndpoint});const reg=await navigator.serviceWorker.getRegistration("/agent/");const sub=await reg?.pushManager.getSubscription();await sub?.unsubscribe();setPushEndpoint("");} await agentRequest("/api/agent/logout", {}); setAgent(null); setPayoutImage(null); setWithdrawalAmount(""); setPushMessage(null); setOrders([]); setBalance(null); setWithdrawals([]); setPendingWithdrawal(null); setPassword(""); setNotice(""); }
    catch (cause) {
      if (cause instanceof AgentRequestError && cause.status === 401) { setAgent(null); setPayoutImage(null); setWithdrawalAmount(""); setPushMessage(null); setOrders([]); setBalance(null); setWithdrawals([]); setPendingWithdrawal(null); setPassword(""); setNotice(""); }
      else setError(errorMessage(cause));
    }
    finally { setBusy(false); }
  }
  async function refreshOrders() {
    if (busy) return;
    setBusy(true); setError("");
    try { await refresh(); setNotice("订单和结算信息已更新"); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function submitWithdrawal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agent || !balance || busy || withdrawalInFlight.current) return;
    let attempt = pendingWithdrawal;
    if (!attempt) {
      const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(withdrawalAmount.trim());
      if (!match) { setError("请输入有效的提现金额，最多保留两位小数。"); return; }
      const amountCents = Number(match[1]) * 100 + Number((match[2] || "").padEnd(2, "0"));
      if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > balance.availableCents) { setError("提现金额须大于零且不超过可申请金额。"); return; }
      if (!payoutImage || payoutImage.size > 500000 || !["image/png","image/jpeg"].includes(payoutImage.type)) { setError("请上传 500 KB 以内的 PNG 或 JPG 收款码。"); return; }
      withdrawalInFlight.current=true; setBusy(true); setError("");
      try {
        const form=new FormData();form.set("method",payoutMethod);form.set("image",payoutImage);form.set("expectedAgentId",agent.id);
        const response=await fetch(storeApiUrl("/api/agent/payout-code"),{method:"POST",credentials:"include",cache:"no-store",body:form,signal:AbortSignal.timeout(15000)});
        const result=await response.json() as {id?:string;message?:string};
        if (!response.ok || !result.id) throw new Error(result.message || "收款码上传失败");
        attempt = { requestId: crypto.randomUUID(), amountCents, uncertain: false, payoutCodeId:result.id };
      } catch (cause) { setError(errorMessage(cause));return; } finally { withdrawalInFlight.current=false;setBusy(false); }
    }
    const previous = attempt;
    const pending = { ...attempt, uncertain: true };
    try { sessionStorage.setItem(withdrawalKey(agent.id), JSON.stringify(pending)); }
    catch { setError("无法保存本次申请记录，请检查浏览器设置后重试。"); return; }
    setPendingWithdrawal(pending); withdrawalInFlight.current = true; setBusy(true); setError(""); setNotice("");
    let submitted = false;
    try {
      await agentRequest("/api/agent/withdrawals", { amountCents: pending.amountCents, requestId: pending.requestId, expectedAgentId: agent.id, payoutCodeId:pending.payoutCodeId });
      submitted = true;
      sessionStorage.removeItem(withdrawalKey(agent.id)); setPendingWithdrawal(null); setWithdrawalAmount(""); setPayoutImage(null);
      if (payoutFile.current) payoutFile.current.value = "";
      setNotice("提现申请已提交，等待店主审核。");
      await refresh();
    } catch (cause) {
      if (submitted) { setError("申请已提交，但最新记录未能加载，请刷新查看。"); return; }
      const definitiveRejection = !previous.uncertain && cause instanceof AgentRequestError && cause.status >= 400 && cause.status < 500 && cause.status !== 429;
      if (definitiveRejection) { try { sessionStorage.removeItem(withdrawalKey(agent.id)); } catch { /* Ignore storage errors. */ } setPendingWithdrawal(null); setError(errorMessage(cause)); }
      else setError("申请结果暂未确认。请不要重复提交新申请，可使用下方按钮重试同一申请，或联系店主核实。");
    } finally { withdrawalInFlight.current = false; setBusy(false); }
  }


  if (!agent) return <main className="agent-page agent-auth">
    <section className="agent-card agent-login">
      <div className="agent-auth-icon"><ShieldCheck size={29}/></div>
      <span className="agent-brand">卡密大王</span>
      <h1>登录代理工作台</h1>
      {loading ? <p className="agent-hint" role="status">正在连接工作台…</p> : <>
        <p className="agent-hint">请使用店主提供的代理编号和登录密码。</p>
        <form onSubmit={login}>
          <label htmlFor="agent-code">代理编号</label>
          <input id="agent-code" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={code}
            onChange={event => setCode(event.target.value)} placeholder="输入代理编号" maxLength={32}/>
          <label htmlFor="agent-password">登录密码</label>
          <div className="agent-password-field">
            <input id="agent-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required
              value={password} onChange={event => setPassword(event.target.value)} placeholder="输入登录密码" maxLength={256}/>
            <button type="button" aria-label={showPassword ? "隐藏密码" : "显示密码"} aria-pressed={showPassword}
              onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
          </div>
          {error && <p className="agent-error" role="alert">{error}</p>}
          <button type="submit" className="agent-primary" disabled={busy}>{busy ? "正在登录…" : "登录"}<ArrowRight/></button>
        </form>
        <PushGuide/>
      </>}
    </section>
  </main>;

  return <main className="agent-page">
    <div className="agent-shell">
      <header className="agent-header">
        <div><span className="agent-brand"><Store size={17}/>卡密大王</span><h1>代理工作台</h1></div>
        <div className="agent-actions">
          <button type="button" className="agent-secondary" disabled={busy} onClick={() => void refreshOrders()}><RefreshCw/>刷新</button>
          <button type="button" className="agent-secondary" disabled={pushBusy} onClick={() => void enablePush()}>
            <Bell/>{pushBusy ? "连接中…" : pushEndpoint ? "测试手机推送" : "开启手机推送"}
          </button>
          <button type="button" className="agent-secondary" disabled={busy} onClick={() => void logout()}><LogOut/>退出登录</button>
        </div>
      </header>
      <div className="agent-welcome"><strong>你好，{agent.name}</strong><PushGuide/></div>
      {pushMessage && <p className={pushMessage.error ? "agent-error" : "agent-notice"} role={pushMessage.error ? "alert" : "status"}>{pushMessage.text}</p>}
      <nav className="agent-nav" aria-label="代理工作台快捷入口">
        <a href="#agent-share"><Link2/>推广链接</a>
        <a href="#agent-orders"><ReceiptText/>最近订单</a>
        <a href="#agent-settlement"><HandCoins/>佣金提现</a>
        <a href="#agent-catalog"><Tags/>商品佣金</a>
      </nav>
      {(error || notice) && <div className="agent-message">
        {error ? <p className="agent-error" role="alert">{error}</p> : <p className="agent-notice" role="status">{notice}</p>}
        <button type="button" aria-label="关闭提示" onClick={() => { setError(""); setNotice(""); }}>×</button>
      </div>}
      {balance && <BalanceOverview balance={balance}/>}
      <Promotion key={agent.referralCode} link={`https://musetoken.store/?ref=${agent.referralCode}`}/>
      <OrderHistory orders={orders}/>
      {balance && <section className="agent-card" id="agent-settlement">
        <h2><HandCoins/>佣金提现</h2>
        <p className="agent-hint">可申请 {money(balance.availableCents)}，店主审核通过后次日安排人工打款。请确认收款码与所选方式一致。</p>
        <div className="agent-settlement-layout">
          <form className="agent-withdraw" onSubmit={submitWithdrawal}>
            {pendingWithdrawal ? <p className="agent-error" role="alert">上一笔 {money(pendingWithdrawal.amountCents)} 申请结果尚未确认。请重试同一申请或联系店主核实，避免重复申请。</p> : <>
              <fieldset className="agent-payout-methods" disabled={busy}>
                <legend>收款方式</legend>
                {(["alipay", "wechat"] as const).map(method => <label className="agent-payout-method" key={method}>
                  <input type="radio" name="payout-method" checked={payoutMethod === method} onChange={() => setPayoutMethod(method)}/>
                  <span className={`agent-payment-logo ${method}`} aria-hidden="true">{method === "alipay" ? "支" : <MessageCircle size={18}/>}</span>
                  {method === "alipay" ? "支付宝" : "微信"}{method === "alipay" && <small>推荐</small>}
                  {payoutMethod === method && <Check size={15}/>}
                </label>)}
              </fieldset>
              <label className="agent-upload-box">
                {payoutImage ? <FileImage size={23}/> : <UploadCloud size={23}/>}
                <strong>{payoutImage ? "更换收款码" : "上传本人收款码"}</strong>
                <small>{payoutImage ? payoutImage.name : "PNG 或 JPG，最大 500 KB"}</small>
                <input id="payout-image" ref={payoutFile} type="file" accept="image/png,image/jpeg" disabled={busy}
                  onChange={event => setPayoutImage(event.target.files?.[0] || null)}/>
              </label>
            </>}
            <label htmlFor="withdraw-amount">提现金额（元）</label>
            <div className="agent-link-row">
              <input id="withdraw-amount" type="text" inputMode="decimal" value={pendingWithdrawal ? (pendingWithdrawal.amountCents / 100).toFixed(2) : withdrawalAmount}
                onChange={event => setWithdrawalAmount(event.target.value)} disabled={busy || !!pendingWithdrawal} placeholder="输入提现金额"/>
              <button type="submit" className="agent-primary" disabled={busy || (!pendingWithdrawal && balance.availableCents <= 0)}>
                {busy ? "处理中…" : pendingWithdrawal ? "重试同一申请" : "申请提现"}
              </button>
            </div>
          </form>
          <div className="agent-history">
            <h3>提现记录 <small>{withdrawals.length} 笔</small></h3>
            {!withdrawals.length ? <div className="agent-empty">暂无提现申请</div> : <div className="agent-orders">{withdrawals.map(item =>
              <article className="agent-order" key={item.id}>
                <div>
                  <strong>{money(item.amountCents)}</strong>
                  <p>申请时间 {displayDate(item.requestedAt)}</p>
                  {!!item.dueAt && <p>计划打款 {displayDate(item.dueAt)}</p>}
                </div>
                <span className="agent-status" data-status={item.status}>{withdrawalStatus[item.status] || "状态待确认"}</span>
              </article>
            )}</div>}
          </div>
        </div>
      </section>}
      <AgentCatalog key={agent.id}/>
    </div>
  </main>;
}
