"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import { preload } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gem, ArrowRight, ArrowUpRight, Check, CreditCard, ShieldCheck, ChevronDown, Mail, MessageCircle, Minus, Plus, ShoppingBag, Ticket, X, Headset, ArrowUp } from "lucide-react";
import { customerOrderStatus, DeliveryContents, DeliveryNotice, orderDeliveryText, OrderPayment, PurchaseNotice, RecentOrders, type StoreOrder } from "./OrderFlow";
import { validDeliveryAddress } from "@/lib/delivery-address";
import { muse310, museOld, newAccountDetails, newInviteLimit, oldInviteLimit } from "@/lib/products";
import { accountPriceCents, accountTitle, formatMoney, geminiTerms, plusTerms, storeName, supportQQ, tokenPlans, tokenTerms, token30Terms } from "./catalog";
import { createStoreOrder, fetchVibePayProductStatus, lookupStoreOrder, findStoreOrder, storeApiUrl, type CreateStoreOrder, type OrderSummary, type VibePayProductStatus } from "./store-api";
import { importSavedOrders, readPaymentView, readSavedOrders, saveOrder, setPaymentView, type SavedOrder } from "./saved-orders";
import { SupportContact, SupportGroup, type Contact } from "./SupportContact";
import { isDirectVisit, rememberReferral, storedReferralCode } from "./referral";
import { byDisplayOrder, byTierOrder, type DisplayOrder } from "@/lib/catalog-order";
import { orderedTabs, storeTabs } from "@/lib/store-tabs";
import "./muse.css";
import { FestivalWindow, RamGreeting, Snowfall, SpringScene, WinterMark } from "./SpringFestival";
import { BrandPosition, ServicePreview, servicePreview } from "./ServicePreview";
import { codexPhone, geminiPaymentKey, geminiPro, gmailAccount, gptPlusPriceCents, maxOrderQuantity, type GeminiCatalogOffer } from "@/lib/products";
import { publicPages, productPaths, siteUrl } from "@/lib/seo";
import { PublicSchema } from "./PublicSchema";
import { SearchContent } from "./SearchContent";
import {trackProduct} from "./traffic-client";
import { ProductSubpanel } from "./ProductSubpanel";
import { VisitSourceQuestion } from "./VisitSourceQuestion";
import { AnnouncementBar } from "./AnnouncementBar";
import { ChristmasGift, type GiftKind, type GiftStatus } from "./ChristmasGift";
import { GiftCheckout, rememberGiftOrder } from "./GiftCheckout";
import { christmasGift, token30 } from "@/lib/products";

type Product = keyof typeof productPaths;
type TopTabId = typeof storeTabs[number]["id"];
const catalogPath = "/api/catalog/custom";
const firstCatalogUrl = storeApiUrl(catalogPath + "?initial=1");
const catalogRefreshMs = 15_000;
const museSubTabs = [
  { id: "muse", title: "Muse AI", badge: "成品账号", ariaLabel: "Muse AI 成品账号" },
  { id: "muse-token", title: "Muse Token", badge: "额度充值", ariaLabel: "Muse Token" },
] as const;

function topTabForProduct(product: Product): TopTabId {
  return product === "muse-token" ? "muse" : product;
}
function base64UrlToHex(value: string): string {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
    const bin = atob(padded);
    if (bin.length !== 32) return "";
    return Array.from(bin, ch => ch.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  } catch { return ""; }
}

function categoryLogo(category: string): string {
  if (category === "Muse" || category === "Muse Token" || category === "Muse AI") return "muse-logo.svg";
  if (category === "GPT") return "openai-mark.svg";
  return storeTabs.find(tab => tab.label === category)?.logo ?? "store-logo.png";
}

function updateCardSpotlight(event: ReactPointerEvent<HTMLElement>) {
  const bounds = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--mx", `${Math.round(event.clientX - bounds.left)}px`);
  event.currentTarget.style.setProperty("--my", `${Math.round(event.clientY - bounds.top)}px`);
}

function resetCardSpotlight(event: ReactPointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--mx");
  event.currentTarget.style.removeProperty("--my");
}

type ProductOfferCardProps = {
  title: string;
  logo: string;
  amountCents: number;
  priceLabel?: string;
  recommended?: boolean;
  details: readonly string[];
  status?: string;
  sales?: string;
  badge?: string;
  scarce?: boolean;
  onBuy: () => void;
  onRetry?: () => void;
  pausedLabel?: string;
  promotion?: {label:string;endsAt:number};
  saleState?: "soldOut" | "paused" | "checking";
  unavailable?: string;
  limited?: boolean;
  children?: React.ReactNode;
  onChoose?: () => void;
};

function GridGreeting({ count }: { count: number }) {
  return count === 3 ? <RamGreeting /> : null;
}

function usePromotionTime(endsAt?: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!endsAt) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= endsAt) window.clearInterval(timer);
    };
    const timer = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(timer);
  }, [endsAt]);
  if (!endsAt || endsAt <= now) return null;
  const seconds = Math.ceil((endsAt - now) / 1000);
  const end = new Date(endsAt);
  const remaining = seconds > 86400
    ? end.toLocaleString("zh-CN", {month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}) + " 截止"
    : "剩余 " + [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60].map(n => String(n).padStart(2,"0")).join(":");
  return <time dateTime={end.toISOString()}>{remaining}</time>;
}

function ProductOfferCard({ promotion, title, logo, amountCents, priceLabel, recommended, details, status, sales, badge, scarce, onBuy, onRetry, limited, unavailable, saleState, pausedLabel, onChoose, children }: ProductOfferCardProps) {
  if (saleState) {
    unavailable = saleState === "checking" ? (onRetry ? "重新加载" : "加载中…") :
      saleState === "soldOut" ? "已售罄" : pausedLabel ?? "暂停销售";
    badge = onRetry ? "未获取到价格" : unavailable;
    status = undefined;
    scarce = recommended = false;
  }
  const promoTime = usePromotionTime(unavailable ? undefined : promotion?.endsAt);
  const className = "muse-offer" + (limited ? " is-limited" : "") + (promoTime ? " is-promoted" : "");
  return <article className={className} data-sale={saleState} onPointerMove={updateCardSpotlight} onPointerLeave={resetCardSpotlight}>
    <span className="muse-offer-spotlight" aria-hidden="true" />
    <span className="muse-offer-brand">
      <Image src={assetBase + "/sites/muse/" + logo} width={logo === "mail-com.svg" ? 64 : 36} height={36} alt="" />
      <span>{title}{recommended && <span className="muse-recommend">推荐</span>}</span>
      <span className={scarce && !promoTime ? "muse-offer-badge is-scarce" : "muse-offer-badge"}>{promoTime ? promotion?.label : badge ?? (scarce ? "市场稀缺" : "余量充足")}</span>
    </span>
    <span className="muse-offer-price">
      <strong>{saleState === "checking" ? "¥ —" : "¥" + formatMoney(amountCents).replace(/\.00$/, "")}</strong>
      {priceLabel && <span>{priceLabel}</span>}
    </span>
    <div className="muse-offer-details">{details.map(detail => <span key={detail}>{detail}</span>)}{children}</div>
    {(status || sales || promoTime) && <span className="muse-offer-meta">
      {promoTime && (badge || scarce) && <span>{badge ?? "市场稀缺"}</span>}
      {promoTime}
      {status && <span>{status}</span>}
      {sales && <span className="muse-offer-sales">{sales}</span>}
    </span>}
    <button type="button" className="muse-buy-action" disabled={servicePreview || (!!unavailable && !onRetry)}
      aria-haspopup={onRetry ? undefined : "dialog"}
      aria-label={(unavailable ?? "立即下单") + " · " + title}
      onClick={onRetry ?? (() => { onChoose?.(); onBuy(); })}>
      {unavailable ?? (servicePreview ? "预览中" : <>立即下单 <ArrowRight size={15} aria-hidden="true" /></>)}
    </button>
  </article>;
}

const brandArt = {
  muse: ["glass/muse-logo.webp"], gpt: ["glass/openai-mark.webp"], claude: ["claude.svg"],
  mail: ["glass/mail-com.webp"], gmail: ["glass/gmail-mark.webp"],
  gemini: ["glass/gemini.webp", "glass/antigravity.webp"],
} as const satisfies Record<TopTabId, readonly string[]>;

function prepareBrand(id: TopTabId) {
  for (const path of brandArt[id]) preload(assetBase + "/sites/muse/" + path, {as: "image", fetchPriority: "low"});
}

function BrandImage({ art, fallback, size, alt = "" }: { art: string; fallback: string; size: number; alt?: string }) {
  const [failed, setFailed] = useState(false);
  return <Image src={assetBase + "/sites/muse/" + (failed ? fallback : art)}
    width={size} height={size} alt={alt} loading="eager" draggable={false}
    onError={failed || art === fallback ? undefined : () => setFailed(true)} />;
}

function GeminiFloatingLogo() {
  return <div className="gemini-floating-logo" role="img" aria-label="Gemini × Antigravity">
    <span><BrandImage art={brandArt.gemini[0]} fallback="gemini.svg" size={92} />Gemini</span>
    <b aria-hidden="true">×</b>
    <span><BrandImage art={brandArt.gemini[1]} fallback="antigravity.svg" size={92} />Antigravity</span>
    <WinterMark brand="gemini" />
  </div>;
}

function ProductLogo({ group, secondary }: { group: TopTabId; secondary: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  // Hidden, stacked images are still inside the viewport. Mount each mark only
  // when requested, then keep it mounted for crossfades and instant revisits.
  const [{ visible, seen }, setStage] = useState(() => ({ visible: group, seen: [group] }));

  // Keep the outgoing mark visible until every image in the new one is ready.
  useEffect(() => {
    if (group === visible) return;
    const layer = frame.current?.querySelector('[data-brand="' + group + '"]');
    if (!layer) return;
    let cancelled = false;
    const images = Array.from(layer.querySelectorAll("img"));
    void Promise.allSettled(images.map(img => img.decode())).then(() => {
      if (!cancelled) setStage(previous => ({
        visible: group, seen: previous.seen.includes(group) ? previous.seen : [...previous.seen, group],
      }));
    });
    return () => { cancelled = true; };
  }, [group, visible]);

  return <div ref={frame} className="muse-logo-composition" data-secondary={secondary}>
    <FestivalWindow />
    {storeTabs.map(({ id, label, logo }) => (
      <div key={id} className="muse-logo-layer" data-brand={id} aria-hidden={visible !== id}>
        {(id === group || seen.includes(id)) && (id === "gemini" ? <GeminiFloatingLogo /> : <span className="muse-logo-inner">
          <BrandImage art={brandArt[id][0]} fallback={logo} size={768} alt={label + " 商品标志"} />
          <WinterMark brand={id} />
        </span>)}
      </div>
    ))}
  </div>;
}

type Dialog = "terms" | "orders" | "support" | "request" | null;
type Step = "details" | "notice" | "payment";
type PaymentMethod = "alipay" | "wechat";

const terms = [
  { title: "7 天封号质保", body: "7 天内封号，可以免费换号；请在 8 小时内首次登录验证。有问题请保留订单号和截图联系支持。" },
  { title: "商品内容", body: `${formatMoney(accountPriceCents)} 元包含 1 个 Muse AI 成品账号及该账号的 10 亿 Token，无需另购此额度。${newInviteLimit}。` },
  { title: "邮箱交付", body: "确认收款后，成品账号卡密将发送到你填写的邮箱，请核对邮箱地址。" },
  { title: "首次登录", body: "请按交付邮件登录并检查 Token 额度。如需更改账号安全资料或无法登录，请联系售后。" },
];
const assetBase = process.env.NEXT_PUBLIC_BASE_PATH || "";
const canonicalStore = "https://musetoken.store/";
const gptPlans = [
  { id: "vietnamPlus30", label: "GPT Plus 独享成品号 · 1 个月全程质保", amountCents: gptPlusPriceCents, type: "成品", details: ["个人独享 · 已开通 1 个月 Plus", "无需绑卡 · 可换绑邮箱"] },
  { id: "philippinesTopup", label: "GPT Plus 代充", amountCents: 12800, type: "代充", details: ["账号须为 Free 状态", "订阅质保按货源规则处理"] },
] as const;

let focusTabAfterNavigation: string | null = null;

export function MuseStorefront({ initialProduct = "muse" }: { initialProduct?: Product }) {
  // Start the public price/hold request while the storefront bundle downloads.
  if (!servicePreview) preload(firstCatalogUrl, { as:"fetch", crossOrigin:"anonymous", fetchPriority:"high" });
  const pathname = usePathname();
  const path = pathname.replace(/\/?$/, "/");
  const entry = (Object.keys(productPaths) as Product[]).find(id => productPaths[id] === path);
  const current = entry ?? (path === "/" ? "muse" : initialProduct);
  const pagePath = path === "/" ? "/" : productPaths[current];
  useEffect(() => {
    const { title, description } = publicPages[pagePath];
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", siteUrl + pagePath);
    for (const [key, value] of Object.entries({ title, description, url: siteUrl + pagePath })) {
      document.querySelector(`meta[property="og:${key}"]`)?.setAttribute("content", value);
    }
  }, [pagePath]);
  return <><PublicSchema path={pagePath}/><ProductView routeProduct={current} pagePath={pagePath} /></>;
}

type HistoryItem = Pick<StoreOrder,"code"|"title"|"amountCents"|"createdAt"|"status"|"quantity"|"support">;

type HistoryAccess = { access:string; orders:HistoryItem[]; expires:number };

async function requestHistory<T>(payload: Record<string,string>): Promise<T> {
  const response = await fetch(storeApiUrl("/api/orders/email"), {
    method:"POST", headers:{"Content-Type":"application/json"}, cache:"no-store",
    body:JSON.stringify(payload), keepalive:payload.action==="end", signal:AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "查询失败，请稍后重试");
  return data;
}

function DeviceSavedOrders({
  savedOrders,
  initialOrders,
  onOpen,
  onError,
}: {
  savedOrders: SavedOrder[];
  initialOrders: StoreOrder[];
  onOpen: (order: StoreOrder) => void;
  onError: (msg: string) => void;
}) {
  const [loadedMap, setLoadedMap] = useState<Record<string, StoreOrder>>(() =>
    Object.fromEntries(initialOrders.map(item => [item.id, item])),
  );
  const [openingId, setOpeningId] = useState("");
  const visibleSaved = savedOrders.slice(0, 8);
  const olderSaved = savedOrders.slice(8);
  const visibleKey = visibleSaved.map(item => item.id).join(",");

  const loadedRef = useRef<Record<string, StoreOrder>>({});
  useEffect(() => {
    if (!visibleSaved.length) return;
    let cancelled = false;
    const syncOrders = async (onlyActive: boolean) => {
      const targets = onlyActive
        ? visibleSaved.filter(item => {
            const cur = loadedRef.current[item.id];
            return !cur || cur.status === "pending" || cur.status === "reported" || cur.status === "processing";
          })
        : visibleSaved;
      if (!targets.length) return;
      const results = await Promise.allSettled(
        targets.map(item => lookupStoreOrder(item.id, item.token)),
      );
      if (cancelled) return;
      setLoadedMap(prev => {
        const next = { ...prev };
        for (const res of results) {
          if (res.status === "fulfilled") next[res.value.id] = res.value;
        }
        loadedRef.current = next;
        return next;
      });
    };
    void syncOrders(false);
    const timer = window.setInterval(() => {
      if (!document.hidden) void syncOrders(true);
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleKey]);

  async function openSaved(saved: SavedOrder) {
    if (openingId) return;
    const cached = loadedMap[saved.id];
    if (cached) {
      onOpen(cached);
      return;
    }
    setOpeningId(saved.id);
    try {
      onOpen(await lookupStoreOrder(saved.id, saved.token));
    } catch {
      onError("订单暂时无法打开，请稍后重试");
    } finally {
      setOpeningId("");
    }
  }

  return <div className="muse-saved-orders email-results device-orders">
    <h3>已保存的订单 · 无需复制</h3>
    <small>仅当前下单设备可见，已发货订单直接展示卡密。</small>
    {visibleSaved.map(saved => {
      const detail = loadedMap[saved.id];
      const isVibe = Boolean(detail?.vibePay);
      const statusText = detail
        ? (isVibe && detail.status === "processing" ? "已付款，处理中" : customerOrderStatus[detail.status])
        : "读取状态中…";
      const deliveredText = detail && detail.status === "complete" ? orderDeliveryText(detail) : "";
      return <article key={saved.id} className="device-order-card">
        <div>
          <strong>{detail?.title ?? saved.title}{detail?.quantity && detail.quantity > 1 ? ` × ${detail.quantity}` : ""}</strong>
          <b>{statusText}</b>
        </div>
        <div>
          <span>订单号 {saved.id}</span>
          {detail && <strong>¥{formatMoney(detail.amountCents + detail.feeCents)}</strong>}
        </div>
        {detail && <small>{new Date(detail.createdAt).toLocaleString("zh-CN")}</small>}
        {deliveredText && <DeliveryContents text={deliveredText}/>}
        {detail?.status === "processing" && <p className="device-order-hint">正在处理中，发货后卡密将自动显示在此处并同步发至邮箱。</p>}
        <button type="button" className="history-action device-order-open" disabled={openingId === saved.id} onClick={() => void openSaved(saved)}>
          {openingId === saved.id ? "正在打开…" : detail?.status === "pending" ? "继续去付款 →" : "打开订单详情页 →"}
        </button>
      </article>;
    })}
    {olderSaved.map(saved => (
      <button key={saved.id} type="button" onClick={() => void openSaved(saved)}>
        <ShoppingBag size={14}/><span>{saved.title} · {saved.id}</span><ArrowRight size={15}/>
      </button>
    ))}
  </div>;
}

function BuyerDelivery({ email, access, orderCode }: { email:string; access:string; orderCode:string }) {
  const [messages,setMessages] = useState<string[] | null>(null);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState("");
  const [copied,setCopied] = useState(-1);
  async function reveal() {
    if (messages) { setMessages(null); setCopied(-1); setError(""); return; }
    setLoading(true);
    setError("");
    try {
      const result = await requestHistory<{messages:string[]}>({action:"delivery",email,access,orderCode});
      setMessages(result.messages);
    } catch (e) { setError(e instanceof Error ? e.message : "发货内容暂不可用"); }
    finally { setLoading(false); }
  }
  return <section className="buyer-delivery">
    <button type="button" className="history-action" disabled={loading} aria-expanded={!!messages} onClick={()=>void reveal()}>
      {loading ? "读取中…" : messages ? "收起发货信息" : "查看卡密与发货信息"}
    </button>
    {messages?.length===0 && <p>这笔订单没有可展示的发货正文，请查收原邮件或联系售后。</p>}
    {messages?.map((text,i)=><div key={i}>
      <strong>{i===0 ? "最新发货内容" : "历史发货内容"}</strong>
      <pre>{text}</pre>
      <button type="button" className="history-action" onClick={async()=>{
        try { await navigator.clipboard.writeText(text); setCopied(i); setError(""); }
        catch { setError("请选中发货内容手动复制"); }
      }}>{copied===i ? "已复制" : "复制发货内容"}</button>
    </div>)}
    {error && <p role="alert" className="muse-error">{error}</p>}
  </section>;
}

function EmailOrders() {
  const [email,setEmail]=useState("");
  const [id,setId]=useState("");
  const [code,setCode]=useState("");
  const [retry,setRetry]=useState(0);
  const [verified,setVerified]=useState<HistoryAccess | null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [updates,setUpdates]=useState<Record<string,StoreOrder["status"]>>({});
  const items=verified?.orders.map(item=>({...item,status:updates[item.code] ?? item.status}));
  const watching=items?.some(item=>["pending","reported","processing"].includes(item.status));
  useEffect(()=>{
    if (!verified || !watching) return;
    let stopped=false, busy=false;
    const refresh=async()=>{
      if (stopped || busy || document.hidden || Date.now()>=verified.expires) return;
      busy=true;
      try {
        const result=await requestHistory<{orders:Pick<HistoryItem,"code"|"status">[]}>({
          action:"statuses",email:email.trim(),access:verified.access,
        });
        if (!stopped) setUpdates(Object.fromEntries(result.orders.map(item=>[item.code,item.status])));
      } catch { /* Keep the last successful snapshot and retry on the next tick. */ }
      finally { busy=false; }
    };
    const timer=window.setInterval(refresh,6000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{stopped=true;window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[verified,watching,email]);
  const inputRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if (!id) return;
    inputRef.current?.focus();
    const end=Date.now()+60000;
    const timer=window.setInterval(()=>{
      const left=Math.max(0,Math.ceil((end-Date.now())/1000));
      setRetry(left);
      if (!left) window.clearInterval(timer);
    },1000);
    return ()=>window.clearInterval(timer);
  },[id]);
  useEffect(()=>{
    if (!verified) return;
    const clear=()=>{setVerified(null);setError("查询已结束，请重新验证邮箱。");};
    const check=()=>{if (Date.now()>=verified.expires) clear();};
    const timer=window.setTimeout(clear,Math.max(0,verified.expires-Date.now()));
    document.addEventListener("visibilitychange",check);
    window.addEventListener("pagehide",clear);
    return ()=>{
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange",check);
      window.removeEventListener("pagehide",clear);
      void requestHistory({action:"end",email:email.trim(),access:verified.access}).catch(()=>{ /* Server expiry still applies. */ });
    };
  },[verified,email]);

  async function submit(action:"send"|"verify") {
    if (busy) return;
    setError("");setBusy(true);
    try {
      if (action==="send") {
        const result=await requestHistory<{id:string}>({action,email:email.trim()});
        setId(result.id);setCode("");setRetry(60);
      } else {
        const expires=Date.now()+300000;
        const result=await requestHistory<Omit<HistoryAccess,"expires">>({action,email:email.trim(),id,code});
        setUpdates({}); setVerified({...result,expires}); setCode(""); setId("");
      }
    } catch(e) {setError(e instanceof Error?e.message:"暂时无法查询，请稍后重试");}
    finally {setBusy(false);}
  }
  return <>
    {verified ? <div className="history-verified">
      <strong>邮箱已验证 · 5 分钟内可查看</strong>
      <button type="button" className="history-action" onClick={()=>{setVerified(null);setEmail("");}}>结束查询</button>
    </div> : <form className="muse-order-lookup email-history" onSubmit={e=>{e.preventDefault();void submit(id?"verify":"send");}}>
      <label htmlFor="history-email">下单时填写的收件邮箱</label>
      <input id="history-email" type="email" autoComplete="email" placeholder="请输入下单邮箱" required maxLength={254} readOnly={busy}
        value={email} onChange={e=>{setEmail(e.target.value);setId("");setCode("");setError("");}}/>
      {id ? <>
        <label htmlFor="history-code">邮箱验证码</label>
        <input id="history-code" ref={inputRef} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
          placeholder="输入 6 位验证码" required readOnly={busy} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))}/>
        <p role="status">若该邮箱有订单，请查收验证码，5 分钟内有效。未收到时请检查垃圾邮件或核对邮箱。</p>
      </> : <p>验证邮箱后，可查询订单并查看已发送的卡密。验证码请勿转发。</p>}
      <button type="submit" className="muse-primary" disabled={busy}>{busy?"处理中…":id?"验证并查询订单":"获取邮箱验证码"}<ArrowRight size={16}/></button>
      {id && <button type="button" className="history-action" disabled={busy||retry>0} onClick={()=>void submit("send")}>{retry>0?retry+" 秒后可重新发送":"重新发送验证码"}</button>}
    </form>}
    {error && <p className="muse-error" role="alert">{error}</p>}
    {items && <div className="muse-saved-orders email-results">
      <h3 role="status">{items.length ? "最近 "+items.length+" 笔订单" : "该邮箱暂无订单，请检查下单邮箱。"}</h3>
      {items.length>0 && <small>点击已完成订单查看发货正文。附件请到原邮箱查收。</small>}
      {items.map(item=><article key={item.code+"-"+item.createdAt}>
        <div><strong>{item.title} × {item.quantity ?? 1}</strong>
          <b>{customerOrderStatus[item.status]}</b></div>
        <div><span>订单码 {item.code}</span><strong>¥{formatMoney(item.amountCents)}</strong></div>
        <small>{new Date(item.createdAt).toLocaleString("zh-CN")}</small>
        {item.status==="complete" && verified?.orders.some(original=>original.code===item.code && original.status!=="complete") &&
          <DeliveryNotice code={item.code} title="订单已完成" message="请查看订单下方的发货信息，或前往下单邮箱查收邮件。"/>}
        {verified && item.status==="complete" && <BuyerDelivery email={email.trim()} access={verified.access} orderCode={item.code}/>}
        <details><summary>联系售后</summary>{item.support ? <SupportContact contact={item.support}/> : <p>QQ　{supportQQ}</p>}</details>
      </article>)}
    </div>}
  </>;
}

function ProductView({ routeProduct,pagePath }: { routeProduct: Product; pagePath:keyof typeof publicPages }) {
  const [productTabs,setProductTabs]=useState<readonly typeof storeTabs[number][]>(storeTabs);
  useEffect(()=>{
    const controller=new AbortController();
    void fetch(storeApiUrl("/api/navigation"),{cache:"no-store",signal:controller.signal})
      .then(r=>r.json()).then(data=>setProductTabs(orderedTabs(data.tabs) ?? storeTabs)).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  const [orderOverride, setOrderOverride] = useState<Product | null>(null);
  const product = orderOverride ?? routeProduct;
  const [prevProduct, setPrevProduct] = useState<Product>(product);
  const [topDirection, setTopDirection] = useState<"next" | "prev">("next");
  const [dialog, setDialog] = useState<Dialog>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const browseEvents = {
    onMouseDownCapture(event: React.MouseEvent) {
      press.current = { x: event.clientX, y: event.clientY };
    },
    onClickCapture(event: React.MouseEvent) {
      const start = press.current;
      press.current = null;
      if (start && event.detail && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    onDragStart(event: React.DragEvent) { event.preventDefault(); },
  };
  const checkoutRef = useRef<HTMLDialogElement>(null);
  const orderRequestRef = useRef("");
  const pendingOrders = useRef(new Map<string, string>());
  const receiptRequest = useRef(0);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [giftCheckout, setGiftCheckout] = useState<GiftKind | null>(null);
  const [partnerOpened, setPartnerOpened] = useState(false);
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftRemaining, setGiftRemaining] = useState<number | null>(null);
  const [step, setStep] = useState<Step>("details");
  const [email, setEmail] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [activeOrder, setActiveOrder] = useState<StoreOrder | null>(null);
  const [freshOrderId, setFreshOrderId] = useState("");
  const [returnedOrderId, setReturnedOrderId] = useState("");
  const [error, setError] = useState("");
  const [hasAnnouncement, setHasAnnouncement] = useState(false);
  useEffect(() => {
    const onPopState = () => {
      if (/(?:^|[#&])(?:order|token|o|tb)=/.test(window.location.hash) || readPaymentView()) return;
      orderRequestRef.current = "";
      setCreatingOrder(false);
      setCheckoutOpen(false);
      setGiftCheckout(null);
      setOrderOverride(null);
      setStep("details");
      setActiveOrder(null);
      setError("");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  if (prevProduct !== product) {
    const prevTop = productTabs.findIndex(t=>t.id===topTabForProduct(prevProduct));
    const nextTop = productTabs.findIndex(t=>t.id===topTabForProduct(product));
    if (prevTop !== nextTop) setTopDirection(nextTop > prevTop ? "next" : "prev");
    setCheckoutOpen(false);
    setGiftCheckout(null);
    setPrevProduct(product);
  }
  const isClaude = product === "claude";
  const [chosenClaude,setClaudeIndex] = useState<number|null>(null);
  const usesPlan = product === "gpt" || isClaude;
  const isGemini = product === "gemini";
  const [geminiOffer, setGeminiOffer] = useState<GeminiCatalogOffer | null>(null);
  const [geminiOfferError, setGeminiOfferError] = useState(false);
  const [quotedPrice, setQuotedPrice] = useState(0);
  useEffect(() => {
    if (!isGemini) return;
    const signal = new AbortController();
    let loading = false;
    async function refresh() {
      if (loading || document.hidden || signal.signal.aborted) return;
      loading = true;
      try {
        const response = await fetch(storeApiUrl("/api/catalog/gemini"), { cache: "no-store", signal: AbortSignal.any([signal.signal, AbortSignal.timeout(9000)]) });
        if (!response.ok) throw new Error("Offer unavailable");
        const offer: GeminiCatalogOffer = await response.json();
        if (!signal.signal.aborted) { setGeminiOffer(offer); setGeminiOfferError(false); }
      } catch {
        if (!signal.signal.aborted) setGeminiOfferError(true);
      } finally { loading=false; }
    }
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => { signal.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [isGemini]);
  const geminiEarlyRemaining = geminiOffer?.earlyRemaining ?? geminiPro.earlyLimit;
  const geminiEarlyPrice = quantity <= geminiEarlyRemaining;
  const geminiStatus = !geminiOfferError && geminiOffer?.supplierStock === "in_stock"
    ? "余量充足" : "可下单 · 核款后邮件交付";
  const [tokenPlanId, setTokenPlanId] = useState<string>(tokenPlans[0].id);
  const [salesCounts,setSalesCounts] = useState<Record<string,number> | null>(null);
  const [orderTotal,setOrderTotal] = useState<number | null>(null);
  const refreshSales = useCallback(async () => {
    try {
      const response = await fetch(storeApiUrl("/api/catalog/sales"),{cache:"no-store",signal:AbortSignal.timeout(10000)});
      const data = response.ok ? await response.json() : null;
      if (data?.counts && typeof data.counts === "object") setSalesCounts(data.counts);
      if (Number.isSafeInteger(data?.orderTotal)) setOrderTotal(data.orderTotal);
    } catch { /* Keep the last known total and retry on the next interval. */ }
  },[]);
  useEffect(() => {
    const refresh = () => { if (!document.hidden) void refreshSales(); };
    const timer = window.setInterval(refresh,30000);
    document.addEventListener("visibilitychange",refresh);
    refresh();
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange",refresh); };
  },[refreshSales]);
  const [gptPlanId, setGptPlanId] = useState<string>(gptPlans[0].id);
  const [phoneSelected, setPhoneSelected] = useState(false);
  const isPhone = product === "gpt" && phoneSelected;
  const [displayOrder,setDisplayOrder] = useState<DisplayOrder>({});
  const [baseCustomProducts,setCustomProducts]=useState<{id:string;title:string;category:string;description:string;priceCents:number}[]>([]);
  const [priceOverrides,setPriceOverrides] = useState<Record<string,number>>({});
  const [holds,setHolds] = useState<Record<string,"soldOut"|"paused"> | null>(null);
  const [catalogError,setCatalogError] = useState(false);
  const [promotions,setPromotions] = useState<Record<string,{label:string;endsAt:number;priceCents?:number}>>({});
  useEffect(() => {
    const deadlines = Object.values(promotions).map(offer => offer.endsAt);
    if (!deadlines.length) return;
    const delay = Math.max(0, Math.min(...deadlines) - Date.now());
    const timer = window.setTimeout(() => {
      setPromotions(current => Object.fromEntries(Object.entries(current).filter(([,offer]) => offer.endsAt > Date.now())));
    }, Math.min(delay, 2147483647));
    return () => window.clearTimeout(timer);
  }, [promotions]);
  const priceFor = (key:string, fallback:number) => promotions[key]?.priceCents ?? priceOverrides[key] ?? fallback;
  const customProducts = baseCustomProducts.map(item => ({
    ...item, priceCents:priceFor("custom:"+item.id,item.priceCents),
  }));
  const firstCatalogRequest = useRef(true);
  const catalogRequest = useRef<Promise<boolean> | null>(null);
  const refreshCatalog = useCallback(() => {
    if (catalogRequest.current) return catalogRequest.current;
    async function load() {
      try {
        // A tab opened in the background can have an old unconsumed preload.
        // Give retries and refreshes their own URL, always checked with the server.
        const useInitial = firstCatalogRequest.current && !servicePreview && performance.now() < catalogRefreshMs;
        firstCatalogRequest.current = false;
        const response = await fetch(useInitial ? firstCatalogUrl : storeApiUrl(catalogPath), {
          cache:"no-store", signal:AbortSignal.timeout(10000),
        });
        const data = response.ok ? await response.json() : null;
        if (!Array.isArray(data?.items)) throw new Error();
        setDisplayOrder(data.displayOrder ?? {});
        setCustomProducts(data.items);
        setPriceOverrides(data.prices && typeof data.prices === "object" ? data.prices : {});
        setPromotions(data.promotions ?? {});
        setHolds(data.holds ?? {});
        setCatalogError(false);
        if (!Number.isInteger(data.giftRemaining)) return false;
        setGiftRemaining(data.giftRemaining);
        setGiftBusy(data.giftBusy === true);
        return true;
      } catch {
        setCatalogError(true);
        return false;
      } finally { catalogRequest.current = null; }
    }
    catalogRequest.current = load();
    return catalogRequest.current;
  }, []);
  useEffect(() => {
    function refresh() { if (!document.hidden) void refreshCatalog(); }
    refresh();
    const timer = window.setInterval(refresh, catalogRefreshMs);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [refreshCatalog]);
  function retryCatalog() {
    setCatalogError(false);
    void refreshCatalog();
  }
  const offerProps = (key:string) => ({
    saleState: holds ? holds[key] : "checking" as const,
    promotion: promotions[key],
    onRetry: !holds && catalogError ? retryCatalog : undefined,
  });
  const [stock, setStock] = useState<Record<string, boolean | null>>({});
  const [requestText, setRequestText] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState("");
  const requestId = useRef("");
  const proProducts = customProducts.filter(item => item.category === "GPT" && item.title === "GPT Pro 100 美元档 · 30 天直充");
  const monthlyTerms = [
    { title: "独享月卡", body: "Google AI Pro 个人订阅 1 个月，非家庭组。可用于 Gemini 对话、文档分析和编程辅助。模型、额度和附加权益以 Google 账号实际显示为准。" },
    { title: "兑换条件", body: "仅限没有有效会员的个人 Google 账号，不能叠加。请先确认所在地区及账号可用。曾试用或参加优惠的账号可能有权益限制。" },
    { title: "邮件交付", body: "确认收款后将卡密和兑换教程发至收件邮箱，请自行兑换。无需提供账号密码或验证码。" },
    { title: "订阅质保 30 天", body: "质保期内掉订阅，按剩余天数退差价。账号封禁不在质保范围。Antigravity 的地区、网络和登录验证问题不属于订阅售后，请先确认能正常登录。" },
  ];
  const ultraId = "cf572146-b9ed-4143-856a-1130a43db68c";
  const ultraTerms = [
    { title: "Ultra 5X 独享月卡", body: "Google AI Ultra 5X 个人订阅 1 个月，非家庭组。具体功能和使用额度以账号实际显示为准。" },
    { title: "仅限无订阅账号", body: "请确认 Google 账号可正常登录且原订阅已到期。不能叠加充值，原订阅未到期导致的兑换失败不在质保范围内。" },
    { title: "邮件交付", body: "确认收款后通过邮件发送兑换码和使用说明。请尽快前往随卡提供的专属页面自行兑换，不要囤码。无需提供密码或验证码。" },
    { title: "订阅质保 30 天", body: "账号封禁、个人 Google 账号风控导致的登录问题不在质保范围内。订阅异常请凭订单号联系店主。" },
  ];
  const geminiProducts = customProducts.filter(item => item.category.toLowerCase() === "gemini");
  const [selectedGemini, setSelectedGemini] = useState<(typeof customProducts)[number] | null>(null);
  const monthly = isGemini && selectedGemini ? geminiProducts.find(item => item.id === selectedGemini.id) ?? selectedGemini : null;
  const geminiPlanId = monthly ? "custom:" + monthly.id : geminiPro.id;
  const geminiThreePrice = priceFor(geminiPro.id, geminiEarlyPrice ? geminiPro.earlyPriceCents : geminiPro.regularPriceCents);
  const claudeProducts = customProducts.filter(item => item.category.toLowerCase() === "claude");
  const sortedClaude = byDisplayOrder(claudeProducts,displayOrder.Claude,item=>"custom:"+item.id);
  const claudeTabs = displayOrder.Claude && sortedClaude.length && !/kyc|门户验证/i.test(sortedClaude[0].title) ? [1,0] : [0,1];
  const kycProducts = claudeProducts.filter(item=>/kyc|门户验证/i.test(item.title));
  const onlyTopup = kycProducts.length > 0 && kycProducts.every(item=>holds?.["custom:"+item.id]==="paused")
    && claudeProducts.some(item=>!kycProducts.includes(item) && !holds?.["custom:"+item.id]);
  const claudeIndex = chosenClaude ?? (onlyTopup ? 1 : claudeTabs[0]);
  const claudeOffers = sortedClaude.filter(item => (/kyc|门户验证/i.test(item.title) ? 0 : 1) === claudeIndex);
  const otherProducts = customProducts.filter(item => !proProducts.includes(item) && !claudeProducts.includes(item) && !geminiProducts.includes(item) && item.category.toUpperCase() !== "GPT");
  const displayedGptPlans = [
    ...gptPlans.map(plan => ({ ...plan, amountCents: priceFor(plan.id, plan.amountCents) })),
    ...customProducts.filter(item=>item.category.toUpperCase()==="GPT" && !proProducts.includes(item)).map(item=>({
      id:"custom:"+item.id,label:item.title,amountCents:item.priceCents,type:"",details:[item.description],
    })),
    ...proProducts.map(item => ({
      id: `custom:${item.id}`,
      label: item.title,
      amountCents: item.priceCents,
      type: "直充",
      details: ["自有账号直充 · 核款后发卡", "订阅质保 30 天，不保封号"],
    })),
  ];
  // Use each visible card's existing sales baseline and 100+ display rule once.
  const sales = new Map<string,string>();
  function includeSales(key:string,baseline:number) {
    if (sales.has(key)) return;
    const count = baseline + Math.max(0,Number(salesCounts?.[key]) || 0);
    if (count < 10) return;
    const capped = baseline === 100 || count > 100;
    const visible = Math.min(100,count);
    sales.set(key,"销量 " + visible + (capped ? "+" : ""));
  }
  includeSales("gpt:gmailAccount",89);
  includeSales("gpt:mailCom",57);
  includeSales("gpt:" + codexPhone.id,0);
  for (const plan of gptPlans) includeSales("gpt:" + plan.id,plan.id === "philippinesTopup" ? 82 : 100);
  for (const plan of tokenPlans) includeSales("token:" + plan.id,plan.id === token30.id ? 0 : plan.id === "300" ? 76 : 100);
  for (const item of [...customProducts.filter(item=>item.category.toUpperCase()==="GPT"),...otherProducts]) includeSales("gpt:custom:" + item.id,0);
  const customProduct = customProducts.find(item => `custom:${item.id}` === gptPlanId);
  const gptPlan = gptPlans.find(plan => plan.id === gptPlanId) || gptPlans[0];
  const selectedTokenPlan = tokenPlans.find(plan => plan.id === tokenPlanId) || tokenPlans[0];
  const [accountPlan, setAccountPlan] = useState("warranty");
  const isOld = product === "muse" && accountPlan === museOld.id;
  const isLimited = product === "muse" && accountPlan === muse310.id;
  const isToken = product === "muse-token";
  const isToken30 = isToken && selectedTokenPlan.id === token30.id;
  const productTitle = isOld ? museOld.title : isLimited ? muse310.title : isPhone ? codexPhone.title : isGemini ? (monthly?.title ?? geminiPro.title) : product === "gmail" ? gmailAccount.title : product === "mail" ? "Mail.com · 邮箱账号" : usesPlan ? (customProduct?.title || `GPT · ${gptPlan.label}`) : isToken ? `Muse Token · ${selectedTokenPlan.label}` : accountTitle;
  let purchaseTerms: ReadonlyArray<{ title: string; body: string }> = isLimited ? [{ title: "绝版号 · 无封号记录超稳老号", body: muse310.guide }] : isOld ? [
    { title: "超稳老号", body: "已过风控期，零封号记录。封号可补，请保留订单号联系售后。" },
    { title: "商品内容", body: `每份包含 1 个自带 10 亿 Token 的老号。${oldInviteLimit}。充值卡需另购。` },
    ...terms.slice(2),
  ] : [
    terms[0],
    { title: "商品内容", body: `${formatMoney(priceFor("museWarranty", accountPriceCents))} 元包含 1 个 Muse AI 成品账号及该账号的 10 亿 Token，无需另购此额度。${newInviteLimit}。` },
    ...terms.slice(2),
  ];
  if (isPhone) {
    purchaseTerms = [
      { title: "商品内容", body: "Codex Verify Phone 单独销售，不含 GPT 账号或订阅。" },
      { title: "邮件交付", body: "核实收款后，商品凭据将发送到收件邮箱。请勿向客服发送密码或短信验证码。" },
    ];
  } else if (isGemini) {
    purchaseTerms = monthly ? (monthly.id === ultraId ? ultraTerms : monthlyTerms) : geminiTerms;
  } else if (isToken) {
    purchaseTerms = isToken30 ? token30Terms : tokenTerms;
  } else if (product === "gmail") {
    purchaseTerms = gmailAccount.terms;
  } else if (product === "mail") {
    purchaseTerms = [
      { title: "商品内容", body: "Mail.com 邮箱账号，交付内容为邮箱与密码；请先确认你会使用 Mail.com 邮箱。" },
      { title: "交付与售后", body: "核实收款后通过邮件交付；若库存暂时不足，交付可能延迟，可联系售后查询进度。" },
    ];
  } else if (usesPlan) {
    purchaseTerms = customProduct ? [
      { title: "商品说明", body: customProduct.description },
      { title: "交付方式", body: "核实收款后通过邮箱交付，请仔细核对收件邮箱。" },
    ] : gptPlanId === christmasGift.planId ? plusTerms : [
      { title: "商品内容", body: "为你的 Free 账号充值，不能覆盖 Go、Plus 或 Pro 等已有订阅。" },
      { title: "交付与售后", body: "核实收款后发送卡密及对应说明。订阅异常可按货源售后规则处理，账号封禁或风控不在售后范围。" },
    ];
  }
  const warrantyPriceCents = priceFor("museWarranty", accountPriceCents);
  const oldPriceCents = priceFor(museOld.id, museOld.priceCents);
  const limitedPriceCents = priceFor(muse310.id, muse310.priceCents);
  const phonePriceCents = priceFor(codexPhone.id, codexPhone.priceCents);
  const gmailPriceCents = priceFor("gmailAccount", gmailAccount.priceCents);
  const mailPriceCents = priceFor("mailCom", 500);
  const plusPrice = priceFor(christmasGift.planId, gptPlusPriceCents);
  const giftStatus: GiftStatus = giftRemaining === null || !holds
    ? catalogError || holds ? "offline" : "checking"
    : giftRemaining === 0 ? "soldOut" : holds[christmasGift.planId] ? "paused"
    : plusPrice <= christmasGift.priceCents ? "lowerPrice" : giftBusy ? "busy" : "available";
  const amountCents = isOld ? oldPriceCents : isLimited ? limitedPriceCents : isPhone ? phonePriceCents : isGemini ? (monthly?.priceCents ?? geminiThreePrice) : product === "gmail" ? gmailPriceCents : product === "mail" ? mailPriceCents : usesPlan ? (customProduct?.priceCents ?? priceFor(gptPlan.id, gptPlan.amountCents)) : isToken ? priceFor("token:" + selectedTokenPlan.label, selectedTokenPlan.amountCents) : warrantyPriceCents;
  const feeCents = 0;
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("alipay");
  const [vibePayProduct, setVibePayProduct] = useState<VibePayProductStatus | null>(null);
  const selectedVibeKey = isPhone ? codexPhone.id
    : isToken ? "token:" + selectedTokenPlan.label
    : isGemini && !monthly ? geminiPaymentKey(amountCents)
    : usesPlan ? gptPlanId
    : product === "muse" ? (accountPlan === "warranty" ? "museWarranty" : accountPlan)
    : product === "gmail" ? "gmailAccount"
    : product === "mail" ? "mailCom"
    : "";
  const activeVibeEntry = selectedVibeKey ? vibePayProduct?.products[selectedVibeKey] : undefined;
  const isVibePayCheckout = Boolean(
    activeVibeEntry?.enabled &&
    paymentMethod === "alipay" &&
    quantity === 1 &&
    (activeVibeEntry.priceCents === amountCents),
  );
  useEffect(() => {
    let active = true;
    void fetchVibePayProductStatus().then(status => {
      if (active) setVibePayProduct(status);
    });
    return () => { active = false; };
  }, []);
  const [accepted, setAccepted] = useState(false);
  const [orderNumber, setOrderNumber] = useState("");
  const [orderSummary, setOrderSummary] = useState<OrderSummary | null>(null);
  const [savedOrders, setSavedOrders] = useState<SavedOrder[]>([]);
  const [orderError, setOrderError] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [notification, setNotification] = useState("");
  const [queryingOrder, setQueryingOrder] = useState(false);
  useEffect(() => {
    const tag = document.querySelector('meta[name="robots"]');
    const privateView = Boolean(activeOrder || giftCheckout) || step !== "details" || dialog === "orders" || /(?:^|[#&])(?:order|token|o|tb|receipts)=/.test(window.location.hash);
    tag?.setAttribute("content", privateView ? "noindex, nofollow, nosnippet" : "index, follow");
  }, [activeOrder, step, dialog, giftCheckout]);
  const notify = useCallback((message: string) => setNotification(message), []);
  const pendingReferral = useRef<string | undefined>(undefined);
  const [refContact,setRefContact]=useState<Contact>();
  const contact=activeOrder ? activeOrder.support : refContact;
  const temporaryReferral = useRef<string | undefined>(undefined);
  useEffect(() => {
    let code = new URLSearchParams(window.location.search).get("ref");
    if (!code) {
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (isDirectVisit(navigation?.type, document.referrer, window.location.origin)) {
        try { sessionStorage.removeItem("store-referral"); } catch { /* Storage may be disabled. */ }
        return;
      }
      try {code=storedReferralCode(sessionStorage) ?? null;} catch {return;}
    }
    if (!code || !/^[a-f0-9]{32}$/.test(code)) return;
    const sourceCode=code;
    const visitedAt = Date.now();
    const verify = async (code=sourceCode):Promise<boolean> => {
      try {
        const response = await fetch(storeApiUrl(`/api/referral?code=${encodeURIComponent(code)}`), { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (!response.ok) return false;
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || !("valid" in data) || typeof data.valid !== "boolean") return false;
        if (data.valid) {
          setRefContact((data as {support?:Contact}).support);
          try { rememberReferral(sessionStorage, code, visitedAt); }
          catch { temporaryReferral.current = code; }
        } else {
          let previous;
          try {previous=storedReferralCode(sessionStorage);} catch {return true;}
          if (previous && previous!==code) return verify(previous);
        }
        return true;
      } catch { return false; }
    };
    pendingReferral.current = sourceCode;
    let active = true;
    void verify().then(resolved => { if (active && resolved) pendingReferral.current = undefined; });
    return () => { active=false; };
  }, []);
  useEffect(() => {
    if (product === "muse-token" || product === "gemini" || product === "claude" || (product === "gpt" && !isPhone)) return;
    let active = true;
    let loading = false;
    const refresh = async () => {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const path = product === "muse" ? "/api/availability?category=muse" : "/api/availability";
        const response = await fetch(storeApiUrl(path), { cache: "no-store", signal: AbortSignal.timeout(12000) });
        if (!response.ok) throw new Error("库存查询失败");
        const data = await response.json();
        if (active) setStock(data.stock || {});
      } catch { if (active) setStock({}); }
      finally { loading = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, product === "muse" ? 30000 : 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [product, isPhone]);
  const updateOrder = useCallback((order: StoreOrder) => {
    const reconcile = (current: StoreOrder) => {
      if (current.id !== order.id || current.status === "complete") return current;
      if (current.status === "processing" && order.status !== current.status && order.status !== "complete") return current;
      if (current.status === "reported" && ["pending","expired"].includes(order.status)) return current;
      return order;
    };
    if (order.christmasGift) rememberGiftOrder(order);
    setActiveOrder(current => current && reconcile(current));
    setOrders(previous => previous.map(reconcile));
  }, []);

  useEffect(() => {
    if (!servicePreview && !["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname) && window.location.origin !== new URL(canonicalStore).origin) {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const saved = readSavedOrders();
      if (saved.length) params.set("receipts", JSON.stringify(saved));
      window.location.replace(canonicalStore + productPaths[routeProduct].slice(1) + window.location.search + (params.size ? `#${params}` : ""));
      return;
    }
    const params = new URLSearchParams(window.location.hash.slice(1));
    const receipts = params.get("receipts");
    if (receipts) {
      try { importSavedOrders(JSON.parse(receipts)); } catch { /* Ignore invalid transfer data. */ }
      params.delete("receipts");
      window.history.replaceState(null, "", window.location.pathname + window.location.search + (params.size ? `#${params}` : ""));
    }
  }, [routeProduct]);

  useEffect(() => { trackProduct(product); }, [product]);

  useEffect(() => {
    if (!notification) return;
    const timer = window.setTimeout(() => setNotification(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notification]);

  useEffect(() => {
    if (!dialog) return;
    dialogRef.current?.showModal();
  }, [dialog]);

  function leavePendingReceipt() {
    receiptRequest.current++;
    if (window.history.state?.musePayment || /(?:^|[#&])(?:order|token|o|tb)=/.test(window.location.hash)) {
      setPaymentView();
      setReturnedOrderId("");
      notify("");
    }
  }

  function openGiftCheckout(kind: GiftKind) {
    leavePendingReceipt();
    setGiftCheckout(kind);
    setCheckoutOpen(true);
    if (kind === "gpt") void refreshCatalog();
  }

  function openCheckout() {
    leavePendingReceipt();
    setGiftCheckout(null);
    setQuantity(1);
    setAccepted(false);
    setError("");
    orderRequestRef.current = "";
    setCheckoutOpen(true);
  }

  useEffect(() => {
    const node = checkoutRef.current;
    if (!node) return;
    if (checkoutOpen || step !== "details") {
      if (!node.open) node.showModal();
      node.scrollTop = 0;
      node.querySelector(".muse-checkout-viewport")?.scrollTo(0, 0);
    } else node.close();
  }, [checkoutOpen, step]);

  async function closeCheckout() {
    const node = checkoutRef.current;
    if (!node || node.dataset.closing) return;
    receiptRequest.current++;
    orderRequestRef.current = "";
    node.dataset.closing = "true";
    await Promise.allSettled(node.getAnimations().map(animation => animation.finished));
    delete node.dataset.closing;
    node.close();
    setCheckoutOpen(false);
    setGiftCheckout(null);
    setCreatingOrder(false);
    setStep("details");
    setActiveOrder(null);
    setReturnedOrderId("");
    setFreshOrderId("");
    setOrderOverride(null);
    setError("");
    if (step === "payment") setPaymentView();
    if (giftCheckout === "gpt") void refreshCatalog();
  }

  function selectGptSection(phone: boolean) {
    if (phone === phoneSelected) return;
    setPhoneSelected(phone);
    setAccepted(false);
    setQuantity(1);
    setError("");
    orderRequestRef.current = "";
  }

  function selectProduct(next: Product) {
    const nextGroup = topTabForProduct(next);
    if (nextGroup !== activeTopTab) prepareBrand(nextGroup);
    const path = assetBase + productPaths[next];
    setOrderOverride(null);
    setGiftCheckout(null);
    setStep("details");
    setActiveOrder(null);
    setError("");
    if (window.location.pathname === path) return;
    const url = path + window.location.search;
    // Avoid adding back/forward entries for category tabs in WeChat on iPhone.
    const ua = navigator.userAgent;
    if (/iPhone/i.test(ua) && /MicroMessenger\//i.test(ua)) {
      window.history.replaceState(null, "", url);
    } else {
      window.history.pushState(null, "", url);
    }
  }
  useEffect(() => {
    if (focusTabAfterNavigation) {
      document.getElementById(focusTabAfterNavigation)?.focus({ preventScroll: true });
      focusTabAfterNavigation = null;
    }
  }, [product]);

  function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedKey = isPhone ? codexPhone.id : isGemini ? geminiPlanId : product === "gmail" ? "gmailAccount" :
      product === "mail" ? "mailCom" : isToken ? "token:" + selectedTokenPlan.label :
      usesPlan ? gptPlanId : accountPlan === "warranty" ? "museWarranty" : accountPlan;
    if (monthly && !geminiProducts.some(item => item.id === monthly.id && item.priceCents === monthly.priceCents)) {
      setError("商品已更新，请重新选择套餐。");
      return;
    }
    if (holds?.[selectedKey]) {
      const paused = product === "gpt" && !isPhone ? "敬请期待" : "该商品暂停销售";
      setError(holds[selectedKey] === "soldOut" ? "该商品已售罄" : paused);
      return;
    }
    if (isPhone && stock[codexPhone.id] === false) { setError("接码商品暂时缺货，请稍后重试。"); return; }
    if (usesPlan && !isPhone && gptPlanId.startsWith("custom:") && !customProduct) { setError("该商品已下架，请重新选择商品。"); return; }
    if (isToken && !isToken30 && !inviteCode.trim()) {
      setError("请填写需要充值的账号邀请码");
      document.getElementById("muse-invite-code")?.focus();
      return;
    }
    if (!validDeliveryAddress(email.trim())) {
      setError("收件邮箱格式有误，请检查 @ 后的域名和小数点");
      return;
    }
    if (!accepted) {
      setError("请先阅读并同意购买须知");
      return;
    }
    setError("");
    orderRequestRef.current = "";
    setQuotedPrice(amountCents);
    setStep("notice");
  }

  function referralDetails() {
    // Recheck the exact code on the server if the contact preview is still loading.
    const verifyReferral = Boolean(pendingReferral.current);
    let referralCode = pendingReferral.current || temporaryReferral.current;
    if (!referralCode) { try { referralCode = storedReferralCode(sessionStorage); } catch { /* Storage may be disabled. */ } }
    return { referralCode, verifyReferral: verifyReferral || undefined };
  }

  async function createOrder() {
    if (creatingOrder || checkoutRef.current?.dataset.closing) return;
    if (quotedPrice !== amountCents) {
      setError("商品价格已变更，请核对最新金额后重新确认。");
      setStep("details");
      return;
    }
    {
      setCreatingOrder(true);
      setError("");
      const input: CreateStoreOrder = { product: product === "gmail" || product === "mail" || product === "gemini" || isClaude ? "gpt" : product, ...referralDetails(), planId: isPhone ? codexPhone.id : isGemini ? geminiPlanId : product === "gmail" ? "gmailAccount" : product === "mail" ? "mailCom" : isToken ? tokenPlanId : usesPlan ? gptPlanId : accountPlan,
          expectedUnitPriceCents: quotedPrice,
          email: email.trim(), inviteCode: isToken && !isToken30 ? inviteCode.trim() : undefined, quantity,
          method: paymentMethod, acceptedTerms: true };
      // Closing the dialog leaves an already submitted request running. Reopening
      // the same selection joins it. A late response must never launch a cashier.
      const key = JSON.stringify(input);
      const existing = pendingOrders.current.get(key);
      if (existing) {
        orderRequestRef.current = existing;
        return;
      }
      const requestId = orderRequestRef.current ||= crypto.randomUUID();
      pendingOrders.current.set(key, requestId);
      try {
        const order = await createStoreOrder(input, requestId);
        setOrders(previous => [order, ...previous.filter(item => item.id !== order.id)]);
        setSavedOrders(saveOrder(order));
        if (orderRequestRef.current !== requestId) {
          notify("订单已保存，可在「邮箱查订单」中继续付款。");
          return;
        }
        setOrderOverride(product);
        setActiveOrder(order);
        setFreshOrderId(order.id);
        setStep("payment");
        setPaymentView(order);
      } catch (cause) {
        if (orderRequestRef.current === requestId) {
          setError(cause instanceof Error ? cause.message : "创建订单失败，请联系支持。");
        } else notify("未能确认下单结果，请先查单。");
      } finally {
        pendingOrders.current.delete(key);
        if (orderRequestRef.current === requestId) setCreatingOrder(false);
      }
    }
  }

  const openOrder = useCallback((order: StoreOrder) => {
    receiptRequest.current++;
    orderRequestRef.current = "";
    setCreatingOrder(false);
    const targetProduct: Product = order.product === "partner" ? "muse" : order.planId === geminiPro.id || /^Gemini (Pro|Ultra)/i.test(order.title) ? "gemini" : /^Claude /i.test(order.title) ? "claude" : order.product;
    setSavedOrders(saveOrder(order));
    setActiveOrder(order);
    setFreshOrderId("");
    if (order.partnerGift || order.christmasGift) {
      rememberGiftOrder(order);
      setGiftCheckout(order.partnerGift ? "partner" : "gpt");
      setOrders(previous => [order, ...previous.filter(item => item.id !== order.id)]);
      setCheckoutOpen(true);
      setStep("payment");
      setDialog(null);
      setOrderError("");
      setPaymentView();
      return;
    }
    setPrevProduct(targetProduct);
    setGiftCheckout(null);
    if (targetProduct === "gpt") setPhoneSelected(order.planId === codexPhone.id);
    if (targetProduct === "claude") setClaudeIndex(/kyc|门户验证/i.test(order.title) ? 0 : 1);
    setOrderOverride(targetProduct);
    setPaymentMethod(order.method);
    setQuantity(order.quantity ?? 1);
    if (order.product === "muse-token") {
      setInviteCode(order.inviteCode ?? "");
      if (order.email) setEmail(order.email);
      setTokenPlanId(tokenPlans.find(plan => order.title === `Muse Token · ${plan.label}`)?.id || tokenPlans[0].id);
    } else {
      setEmail(order.email);
    }
    setStep("payment");
    setDialog(null);
    setOrderError("");
    setPaymentView(order);
  }, [setOrderError]);

  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => { if (!disposed) setSavedOrders(readSavedOrders()); });
    let loading = "";
    const load = () => {
      const requestedHash = window.location.hash;
      const params = new URLSearchParams(requestedHash.slice(1));
      const view = readPaymentView();
      const id = params.get("order") || params.get("o") || view?.id;
      const tb = params.get("tb");
      const token = params.get("token") || (tb ? base64UrlToHex(tb) : "") ||
        (id && view?.id === id ? view.token : id ? readSavedOrders().find(r => r.id === id)?.token : undefined);
      const vibeReturn = params.get("vibepay") === "return" || Boolean(params.get("o") && tb);
      if (!id || !token) return;
      // Back/forward may fire both popstate and hashchange for a single receipt.
      const key = id + requestedHash;
      if (loading === key) return;
      loading = key;
      const request = ++receiptRequest.current;
      const current = () => !disposed && receiptRequest.current === request &&
        window.location.hash === requestedHash && readPaymentView()?.id === view?.id;
      if (vibeReturn) {
        setReturnedOrderId(id);
        notify("正在确认支付宝付款结果，请勿重复付款。");
      }
      void lookupStoreOrder(id, token, vibeReturn).then(order => {
        if (!current()) return;
        if (vibeReturn) notify("");
        openOrder(order);
        setOrders(previous => [order, ...previous.filter(item => item.id !== order.id)]);
      }).catch(cause => {
        if (current()) notify(cause instanceof Error ? cause.message : "订单链接无法打开");
      }).finally(() => { if (loading === key) loading = ""; });
    };
    load();
    window.addEventListener("hashchange", load);
    window.addEventListener("popstate", load);
    return () => {
      disposed = true;
      window.removeEventListener("hashchange", load);
      window.removeEventListener("popstate", load);
    };
  }, [openOrder, notify]);

  async function queryOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    {
      if (!orderNumber.trim()) { setOrderError("请填写 4 位订单码或订单编号，任选一个即可"); return; }
      if (queryingOrder) return;
      setQueryingOrder(true);
      setOrderError("");
      setOrderSummary(null);
      try {
        const rawInput = orderNumber.trim();
        if (rawInput.includes("order=") || rawInput.includes("o=")) {
          const hashPart = rawInput.includes("#") ? rawInput.slice(rawInput.indexOf("#") + 1) : rawInput;
          const linkParams = new URLSearchParams(hashPart);
          const linkId = linkParams.get("order") || linkParams.get("o") || "";
          const linkTb = linkParams.get("tb");
          const linkToken = linkParams.get("token") || (linkTb ? base64UrlToHex(linkTb) : "");
          if (linkId && linkToken) {
            openOrder(await lookupStoreOrder(linkId, linkToken));
            return;
          }
        }
        const identifier = rawInput;
        const saved = readSavedOrders().find(r => r.code === identifier || r.id.toLowerCase() === identifier.toLowerCase());
        if (saved) { openOrder(await lookupStoreOrder(saved.id, saved.token)); return; }
        if (/^\d{4}$/.test(identifier)) {
          setOrderError("该订单码未保存在本机。请在上方验证下单邮箱，或粘贴完整订单链接。");
          document.getElementById("history-email")?.focus();
          return;
        }
        setOrderSummary(await findStoreOrder(identifier));
      }
      catch (cause) { setOrderError(cause instanceof Error ? cause.message : "订单查询失败，请联系支持。"); }
      finally { setQueryingOrder(false); }
      return;
    }
  }

  const activeTopTab = topTabForProduct(product);
  const activeTopIndex = Math.max(0, productTabs.findIndex(tab => tab.id === activeTopTab));
  const isMuseGroup = activeTopTab === "muse";

  return (
    <div onPointerMove={event => {
      if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
      const control = event.target.closest<HTMLElement>(".partner-entry,.muse-orders-link,.muse-offer,.muse-announcement-cta,.muse-primary");
      if (!control) return;
      const rect = (control.querySelector(".muse-buy-action") ?? control).getBoundingClientRect();
      control.style.setProperty("--hot", Math.min(100, Math.max(0, (event.clientX - rect.left) * 100 / rect.width)) + "%");
    }} className={`muse-storefront spring-shop${hasAnnouncement ? " has-announcement" : ""}`}>
      <AnnouncementBar onSelectProduct={selectProduct} onVisibilityChange={setHasAnnouncement} />
      <style href="partner-navigation" precedence="high">{"@view-transition{navigation:auto}"}</style>
      <link rel="stylesheet" href={assetBase + "/partner/motion.css"} precedence="high" />
      <link rel="stylesheet" href={assetBase + "/sites/muse/spring/theme.css"} precedence="high" />
      <header className="muse-header">
        <Link className="muse-wordmark" href="/" aria-label={`${storeName}首页`} draggable={false} onDragStart={event => event.preventDefault()}>
          <Image src={assetBase + "/sites/muse/store-logo.png"} width={34} height={34} alt="" draggable={false} />
          <span>{storeName}</span>
        </Link>
        <div className="muse-switch" {...browseEvents} role="tablist" aria-label="商品">
          <span className="muse-switch-indicator" style={{ transform: `translateX(${activeTopIndex * 100}%)` }} />
          {productTabs.map(({ id, label, logo }) => {
            const selectedTop = activeTopTab === id;
            return (
              <a draggable={false} key={id} id={`tab-${id}`} href={assetBase + productPaths[id]} role="tab"
                aria-selected={selectedTop} aria-label={label} aria-controls="muse-product-panel"
                tabIndex={selectedTop ? 0 : -1}
                onPointerEnter={() => { if (!selectedTop) prepareBrand(id); }}
                onFocus={() => { if (!selectedTop) prepareBrand(id); }}
                onKeyDown={event => {
                  if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                    event.preventDefault();
                    const last = productTabs.length - 1;
                    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? last :
                      (activeTopIndex + (event.key === "ArrowRight" ? 1 : last)) % productTabs.length;
                    const next = productTabs[nextIndex].id;
                    if (next === activeTopTab && product === next) return;
                    focusTabAfterNavigation = `tab-${next}`;
                    selectProduct(next);
                  }
                }}
                onClick={event => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  if (id !== product || step !== "details") selectProduct(id);
                }}>
                <Image src={assetBase + "/sites/muse/" + logo} width={20} height={20} alt="" draggable={false} />
                <span>{label}</span>
              </a>
            );
          })}
        </div>
        <a className="partner-entry" referrerPolicy="origin" href={assetBase + "/partner/"} onClick={event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          const rect = event.currentTarget.querySelector("svg")?.getBoundingClientRect();
          if (!rect) return;
          try {
            sessionStorage.setItem("portal", (rect.x + rect.width / 2) + "px " + (rect.y + rect.height / 2) + "px");
          } catch { /* The transition has a default origin when storage is unavailable. */ }
        }}>
          <Gem size={17} aria-hidden="true" />合伙人
        </a>
        <button className="muse-orders-link" type="button" onClick={() => { setOrderError(""); setOrderSummary(null); setDialog("orders"); }}>
          <Mail size={17} /> <span>邮箱查订单</span>
        </button>
      </header>
      <SpringScene />

      <main className={isMuseGroup || usesPlan || isGemini ? "muse-product-layout has-subtabs" : "muse-product-layout"} id="muse-product-panel" role="tabpanel" aria-labelledby={isToken ? "subtab-muse-token" : `tab-${activeTopTab}`}>
        <section className={`muse-product-stage is-${product} is-group-${activeTopTab}`} aria-label={productTabs[activeTopIndex]?.label} onDragStart={event => event.preventDefault()} onMouseDown={event => event.preventDefault()}>
          <div className="muse-stage-halo" />
          <ServicePreview total={orderTotal} />
          <Snowfall />
          {!servicePreview && <ChristmasGift status={giftStatus} partnerOpened={partnerOpened} onChoose={openGiftCheckout}/>}
          <ProductLogo group={activeTopTab} secondary={isToken || isPhone} />
          <BrandPosition brand={isPhone ? "codex" : activeTopTab} />
          <div className="muse-pagination" aria-hidden="true" data-visible={isMuseGroup}><i className={product === "muse" ? "active" : ""}/><i className={product === "muse-token" ? "active" : ""}/></div>
          <p className="muse-trust-line">核款发货 <span aria-hidden="true">·</span> 邮箱交付 <span aria-hidden="true">·</span> 售后支持</p>
        </section>

        <section className="muse-checkout-card" aria-label="下单信息">
          <ProductSubpanel page={isClaude ? "claude-" + claudeIndex : isPhone ? "phone" : product} group={activeTopTab} forward={topDirection === "next"}>
          <div {...browseEvents} className="muse-panel-motion">
            {isClaude && <div className="muse-subtabs" role="tablist" aria-label="Claude 服务">
              <span className="muse-subtabs-indicator" style={{ transform: "translateX(" + claudeTabs.indexOf(claudeIndex) * 100 + "%)" }} />
              {claudeTabs.map(index => (
                <button key={index} type="button" role="tab" id={"claude-section-" + index}
                  aria-selected={claudeIndex === index} aria-controls="muse-checkout-form"
                  tabIndex={claudeIndex === index ? 0 : -1}
                  onClick={() => setClaudeIndex(index)}
                  onKeyDown={event => {
                    if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
                    event.preventDefault();
                    const next = event.key === "End" ? claudeTabs[1] : event.key === "Home" ? claudeTabs[0] : 1 - index;
                    setClaudeIndex(next);
                    document.getElementById("claude-section-" + next)?.focus({preventScroll:true});
                  }}>
                  {index === 0 ? <ShieldCheck size={17} /> : <CreditCard size={17} />}
                  <span className="muse-subtab-title">{index ? "Pro 代充" : "KYC 验证"}</span>
                </button>
              ))}
            </div>}
            {product === "gpt" && <div className="muse-subtabs" role="tablist" aria-label="GPT 栏目">
              <span className="muse-subtabs-indicator" style={{ transform: `translateX(${isPhone ? 100 : 0}%)` }} />
              {[["GPT", "账号与代充"], ["Codex", "接码"]].map(([title, label], index) => (
                <button key={title} type="button" role="tab" id={`gpt-section-${index}`}
                  aria-selected={Number(isPhone) === index} aria-controls="muse-checkout-form"
                  tabIndex={Number(isPhone) === index ? 0 : -1}
                  onClick={() => selectGptSection(index === 1)}
                  onKeyDown={event => {
                    if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
                    event.preventDefault();
                    const phone = event.key === "End" || (event.key !== "Home" && !isPhone);
                    selectGptSection(phone);
                    document.getElementById(`gpt-section-${Number(phone)}`)?.focus({ preventScroll: true });
                  }}>
                  <span className="muse-subtab-title">{title}</span>
                  <span className="muse-subtab-tag">{label}</span>
                </button>
              ))}
            </div>}
            {isMuseGroup && <div className="muse-subtabs" role="tablist" aria-label="Muse AI 栏目">
              <span className="muse-subtabs-indicator" style={{ transform: `translateX(${isToken ? 100 : 0}%)` }} />
              {museSubTabs.map((sub, subIndex) => {
                const subSelected = product === sub.id;
                return (
                  <a
                    key={sub.id} draggable={false}
                    id={`subtab-${sub.id}`}
                    href={assetBase + productPaths[sub.id]}
                    role="tab"
                    aria-selected={subSelected}
                    aria-label={sub.ariaLabel}
                    aria-controls="muse-checkout-form"
                    tabIndex={subSelected ? 0 : -1}
                    onKeyDown={event => {
                      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                        event.preventDefault();
                        const nextSub = event.key === "Home" ? museSubTabs[0] : event.key === "End" ? museSubTabs[1] : museSubTabs[(subIndex + 1) % museSubTabs.length];
                        if (nextSub.id === product) return;
                        focusTabAfterNavigation = `subtab-${nextSub.id}`;
                        selectProduct(nextSub.id);
                      }
                    }}
                    onClick={event => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      if (sub.id !== product || step !== "details") selectProduct(sub.id);
                    }}
                  >
                    <span className="muse-subtab-title">{sub.title}</span>
                    <span className="muse-subtab-tag" aria-hidden="true">{sub.badge}</span>
                  </a>
                );
              })}
            </div>}
            <div className="muse-subpanel-motion">
            <header className="muse-checkout-heading">
              {refContact && <button type="button" className="support-open" onClick={()=>setDialog("support")}>联系售后 <ArrowUpRight size={14}/></button>}
              <h1 id="muse-showcase-title">{isClaude ? (claudeIndex ? "Claude Pro 代充" : "Claude KYC 验证") : isPhone ? "Codex 接码" : isGemini ? "Gemini 订阅" : product === "gmail" ? "Gmail 邮箱" : product === "mail" ? "Mail.com 邮箱" : product === "gpt" ? "GPT 账号与代充" : isToken ? "Muse Token 充值" : "Muse AI 账号"}</h1>
              <p className="muse-subtitle">{isClaude ? (claudeIndex ? "1 个月 · 人工充值" : "请核对验证类型 · 本人在官方页面完成验证") : isPhone ? "独立商品 · 核款后邮件交付" : isGemini ? "选择订阅时长 · 邮箱交付" : product === "gmail" ? "谷歌邮箱成品号 · 邮件交付" : product === "mail" ? "邮箱账号 · 邮件交付" : product === "gpt" ? "选择商品 · 邮箱交付" : isToken ? "Token 充值 · 不含账号" : "成品账号 · 选择套餐"}</p>
            </header>
            <div id="muse-checkout-form" className="muse-checkout-viewport muse-showcase" data-gemini={isGemini || undefined} data-claude={isClaude || undefined}>
              {isClaude ? <>
                {claudeOffers.map(item => (
                  <ProductOfferCard key={item.id} onBuy={openCheckout} {...offerProps("custom:" + item.id)}
                    title={item.title} logo="claude.svg" amountCents={item.priceCents}
                    badge={claudeIndex ? "人工代充" : "邮件交付"} pausedLabel={claudeIndex ? undefined : "敬请期待"}
                    details={[item.description]} onChoose={() => setGptPlanId("custom:" + item.id)} />
                ))}
                <GridGreeting count={claudeOffers.length} />
                {!claudeOffers.length && (catalogError && !holds ?
                  <button type="button" className="muse-buy-action" onClick={retryCatalog}>重新加载商品</button> :
                  <p role="status">{holds ? "此服务暂未上架" : "正在加载商品…"}</p>)}
              </> : isGemini ? <>
                {byDisplayOrder(
                  byTierOrder([...geminiProducts, null], item => item ? item.title : geminiPro.title),
                  displayOrder.Gemini,
                  item => item ? "custom:" + item.id : geminiPro.id,
                ).map(item=>item ? (
                  <ProductOfferCard key={item.id} title={item.title} logo="gemini.svg" badge="邮件交付"
                      amountCents={item.priceCents} {...offerProps("custom:" + item.id)}
                      details={[item.description, "核款后通过邮箱发送兑换码和使用说明"]}
                      onChoose={() => setSelectedGemini(item)} onBuy={openCheckout}>
                    <details className="muse-product-summary">
                      <summary>查看{item.id === ultraId ? " Ultra 5X " : " Pro "}月卡兑换与质保</summary>
                      {(item.id === ultraId ? ultraTerms : monthlyTerms).map(term => (
                        <div key={term.title}><strong>{term.title}</strong><p>{term.body}</p></div>
                      ))}
                    </details>
                  </ProductOfferCard>
                ) : (
                  <ProductOfferCard key={geminiPro.id} onBuy={openCheckout} onChoose={() => setSelectedGemini(null)} {...offerProps(geminiPro.id)}
                      title={geminiPro.title}
                      logo="gemini.svg"
                      amountCents={geminiThreePrice}
                      priceLabel={promotions[geminiPro.id]?.priceCents ? "优惠价" : geminiEarlyPrice ? "早鸟价" : "正式价"}
                      details={[
                        "3 个月 Gemini Pro · 支持反重力（Antigravity）",
                        "兑换可能排队或暂停接单 · 收码后 24 小时质保",
                        holds?.[geminiPro.id] ? "恢复销售后可下单" : promotions[geminiPro.id]?.priceCents ? "活动期间按优惠价结算" : geminiOffer?.earlyBirdHeld ? "早鸟名额正在核款，可按正式价下单" :
                          geminiEarlyRemaining === 0 ? "前 100 份早鸟已售完" :
                          !geminiEarlyPrice ? "当前剩余 " + geminiEarlyRemaining + " 份早鸟名额，本单按正式价" :
                          "前 100 份 ¥49，售满后 ¥120",
                      ]}
                      status={geminiStatus}
                      scarce
                  >
                    <details className="muse-product-summary">
                      <summary>查看三个月兑换码的账号条件与售后</summary>
                      {geminiTerms.map(item => <div key={item.title}><strong>{item.title}</strong><p>{item.body}</p></div>)}
                      <div><a href="https://antigravity.google/docs/plans/">Google Antigravity 官方权益说明</a></div>
                    </details>
                  </ProductOfferCard>
                ))}
                <GridGreeting count={geminiProducts.length + 1} />
              </> : product === "gmail" || product === "mail" ? <>
                <ProductOfferCard onBuy={openCheckout} {...offerProps(product === "gmail" ? "gmailAccount" : "mailCom")}
                  title={product === "gmail" ? gmailAccount.title : "Mail.com 邮箱账号"}
                  logo={product === "gmail" ? "gmail-mark.png" : "mail-com.svg"}
                  amountCents={amountCents}
                  details={product === "gmail" ? gmailAccount.details : ["交付邮箱和密码"]}
                  status={stock[product === "gmail" ? "gmailAccount" : "mailCom"] === false ? "库存不足，交付可能延迟" : "核款后邮件交付"}
                  sales={product === "gmail" ? sales.get("gpt:gmailAccount") : sales.get("gpt:mailCom")}
                />
              </> : product === "gpt" ? <>
                {isPhone ? <ProductOfferCard onBuy={openCheckout} {...offerProps(codexPhone.id)} title={codexPhone.title} logo="openai-mark.svg"
                  amountCents={phonePriceCents} priceLabel="接码" badge={stock[codexPhone.id] === true ? "有货" : stock[codexPhone.id] === false ? "缺货" : "库存待确认"}
                  details={["仅含接码商品，不含 GPT 账号或会员", "下单只需填写收件邮箱"]}
                  status={stock[codexPhone.id] === false ? "暂时缺货" : undefined}
                  sales={sales.get("gpt:" + codexPhone.id)}
                /> : <>
                <fieldset className="muse-token-plans gpt-plan-grid">
                  <legend className="sr-only">选择 GPT 商品</legend>
                  {byDisplayOrder(byTierOrder(displayedGptPlans, plan => plan.label), displayOrder.GPT, plan=>plan.id).map(plan => <ProductOfferCard onBuy={openCheckout} {...offerProps(plan.id)}
                    key={plan.id}
                    title={plan.label}
                    logo="openai-mark.svg"
                    amountCents={plan.amountCents}
                    recommended={plan.id === "vietnamPlus30"}
                    priceLabel={plan.type}
                    details={plan.details}
                    pausedLabel="敬请期待"
                    sales={sales.get("gpt:" + plan.id)}
                    onChoose={() => setGptPlanId(plan.id)}
                  />)}
                  <GridGreeting count={displayedGptPlans.length} />
                </fieldset>
                {Object.entries(otherProducts.reduce<Record<string, typeof customProducts>>((groups, item) => {
                  (groups[item.category] ||= []).push(item);
                  return groups;
                }, {})).map(([category, items]) => <div key={category}>
                  <h2 className="custom-category-title">{category}</h2>
                  <fieldset className="muse-token-plans gpt-plan-grid">
                    <legend className="sr-only">{category}</legend>
                    {byDisplayOrder(byTierOrder(items, item => item.title),displayOrder[category.trim()],item=>"custom:"+item.id).map(item => {
                      const id = "custom:" + item.id;
                      return <ProductOfferCard onBuy={openCheckout} {...offerProps(id)}
                        key={id}
                        title={item.title}
                        logo={categoryLogo(category)}
                        amountCents={item.priceCents}
                        details={[item.description]}
                        sales={sales.get("gpt:" + id)}
                        onChoose={() => setGptPlanId(id)}
                      />;
                    })}
                    <GridGreeting count={items.length} />
                  </fieldset>
                </div>)}
                </>}
              </> : isToken ? <>
                <fieldset className="muse-token-plans">
                  <legend className="sr-only">充值档次</legend>
                  {byDisplayOrder([...tokenPlans],displayOrder["Muse Token"],plan=>"token:"+plan.label).map(plan => <ProductOfferCard onBuy={openCheckout} {...offerProps("token:" + plan.label)}
                    key={plan.id}
                    title={"Muse Token · " + plan.label}
                    logo="muse-logo.svg"
                    amountCents={priceFor("token:" + plan.label, plan.amountCents)}
                    badge={plan.id === token30.id ? "自助兑换" : undefined}
                    priceLabel={plan.id === token30.id ? "自动发卡" : plan.id === "10" ? "手动充值" : "兑换码"}
                    details={plan.id === token30.id ? ["核款后自动发码和兑换链接", "可分次充值，支持多个邀请码", "新号上限 30 亿 · 老号上限 300 亿"] : plan.id === "10" ? ["按购买份数充值到同一个 Muse 账号"] : ["每份 1 张兑换码，可用于不同账号", "新号限邀 3 人 · 老号限邀 30 人", "充值前请核对账号剩余额度"]}
                    sales={sales.get("token:" + plan.id)}
                    onChoose={() => { setTokenPlanId(plan.id); setError(""); }}
                  />)}
                  <GridGreeting count={tokenPlans.length} />
                </fieldset>
              </> : <>
              {byDisplayOrder([
                <ProductOfferCard key={"museWarranty"} onBuy={openCheckout} {...offerProps("museWarranty")}
                title="Muse AI · 新号" badge="10 亿 Token"
                logo="muse-logo.svg"
                amountCents={warrantyPriceCents}
                details={newAccountDetails}
                status={stock.museAccount === false ? "库存不足，等待补货" : undefined}
                onChoose={() => { setAccountPlan("warranty"); setError(""); }}
              />,
                <ProductOfferCard key={museOld.id} onBuy={openCheckout} {...offerProps(museOld.id)}
                title="Muse AI · 超稳老号" badge="10 亿 Token"
                logo="muse-logo.svg"
                amountCents={oldPriceCents}
                details={museOld.details}
                onChoose={() => { setAccountPlan(museOld.id); setError(""); }}
              />,
                <ProductOfferCard key={muse310.id} onBuy={openCheckout} {...offerProps(muse310.id)}
                title="Muse 310 亿 Token 成品号"
                badge="绝版号"
                scarce
                logo="muse-logo.svg"
                amountCents={limitedPriceCents}
                details={["无封号记录超稳老号 · 10 亿账号 + 30 次 CDK", "核款后邮件交付 · 按邮件链接兑换 300 亿"]}
                limited onChoose={() => { setAccountPlan(muse310.id); setError(""); }}
              />
              ],displayOrder.Muse,card=>String(card.key))}
              <RamGreeting />
              </>}
            </div>
            </div>
          </div>
          </ProductSubpanel>
          <VisitSourceQuestion />
          <dialog ref={checkoutRef} className="muse-buy" data-gift={giftCheckout || undefined} aria-label="订单与支付"
            onCancel={event => { event.preventDefault(); closeCheckout(); }}
            onClick={event => {
              if (event.target !== event.currentTarget) return;
              const box = event.currentTarget.getBoundingClientRect();
              if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeCheckout();
            }}>
            {step === "details" && giftCheckout ? <GiftCheckout key={giftCheckout} kind={giftCheckout}
              status={giftStatus} plusPrice={plusPrice} referralDetails={referralDetails}
              opened={partnerOpened} onActivated={() => setPartnerOpened(true)}
              support={refContact} onClose={closeCheckout} onReady={openOrder} refresh={refreshCatalog}/>
              : step === "details" ? <>
              <div className={isLimited ? "muse-buy-head is-limited" : "muse-buy-head"}>
                <button type="button" aria-label="关闭下单窗口" onClick={closeCheckout}><X size={19}/></button>
                <span>{isLimited ? "确认订单 · 无封号记录超稳老号" : "确认订单"}</span>
                <h2>{isLimited ? "Muse 310 亿 Token 成品号" : productTitle}{isLimited && <span className="muse-offer-badge is-scarce">绝版号</span>}</h2>
              </div>
              <form className="muse-checkout-viewport" onSubmit={submitDetails} noValidate>
              {product === "muse" && !isLimited && <p className="muse-invite-limit">{isOld ? oldInviteLimit : newInviteLimit}</p>}
              {((usesPlan && !isPhone) || isToken30) && <>
                <details className="muse-product-summary">
                  <summary>所选商品详情</summary>
                  {purchaseTerms.map(item => <div key={item.title}><strong>{item.title}</strong><p>{item.body}</p></div>)}
                </details>
              </>}
              {isToken && !isToken30 && <>
                <div className="muse-email-field muse-invite-field">
                  <label htmlFor="muse-invite-code">账号邀请码 <span className="muse-required-badge">* 必填</span></label>
                  <div className={`muse-input-wrap ${error.includes("邀请码") ? "has-error" : ""}`}><Ticket size={17}/><input id="muse-invite-code" placeholder="必填：请输入需要充值的账号邀请码" required aria-invalid={error.includes("邀请码")} aria-describedby="muse-invite-hint" autoComplete="off" maxLength={128} spellCheck={false} value={inviteCode} onChange={event => { setInviteCode(event.target.value); setError(""); }}/></div>
                  <p className="muse-field-hint" id="muse-invite-hint">请务必填写并核对邀请码，Token 将充值到对应账号</p>
                </div>
              </>}
              <div className="muse-email-field">
                <label htmlFor="muse-email">收件邮箱</label>
                <div className={`muse-input-wrap ${error.includes("邮箱") ? "has-error" : ""}`}>
                  <Mail size={17}/>
                  <input id="muse-email" type="email" placeholder="you@example.com" autoComplete="off" maxLength={254}
                    value={email} onChange={event => { setEmail(event.target.value); setError(""); }} />
                </div>
                  <p className="muse-field-hint">{isToken30 ? "核款后自动发送兑换码和兑换链接。兑换时再填写 6 位大写邀请码。" : isLimited ? "绝版账号、30 次 CDK 和兑换链接将发到此邮箱" : monthly ? "确认收款后将卡密和兑换说明发至此邮箱" : isGemini ? "兑换码和兑换地址将发送至此邮箱" : "交付资料将发送至此邮箱，请仔细核对"}</p>
              </div>
              <div className="muse-payment-row">
                <label htmlFor="muse-quantity">购买数量</label>
                <div className="muse-qty-stepper">
                  <button
                    type="button"
                    className="muse-qty-btn"
                    aria-label="减少数量"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity(current => Math.max(1, current - 1))}
                  >
                    <Minus size={14} strokeWidth={2.4} />
                  </button>
                  <div className="muse-payment-select is-qty">
                    <select id="muse-quantity" value={quantity} onChange={event => setQuantity(Number(event.target.value))}>
                      {Array.from({ length: maxOrderQuantity }, (_, index) => index + 1).map(count => <option key={count} value={count}>{count} 份</option>)}
                    </select>
                    <ChevronDown size={14} aria-hidden="true"/>
                  </div>
                  <button
                    type="button"
                    className="muse-qty-btn"
                    aria-label="增加数量"
                    disabled={quantity >= maxOrderQuantity}
                    onClick={() => setQuantity(current => Math.min(maxOrderQuantity, current + 1))}
                  >
                    <Plus size={14} strokeWidth={2.4} />
                  </button>
                </div>
              </div>
              <div className="muse-payment-row">
                <label id="muse-payment-label" htmlFor="muse-payment-method">支付方式</label>
                <div className="muse-payment-method-wrap">
                  <select
                    id="muse-payment-method"
                    aria-hidden="true"
                    tabIndex={-1}
                    className="muse-payment-native"
                    value={paymentMethod}
                    onChange={event => setPaymentMethod(event.target.value as PaymentMethod)}
                  >
                    <option value="alipay">支付宝</option>
                    <option value="wechat">微信支付</option>
                  </select>
                  <div className="muse-method-pills" role="radiogroup" aria-labelledby="muse-payment-label">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={paymentMethod === "alipay"}
                      className={`muse-method-pill is-alipay${paymentMethod === "alipay" ? " is-active" : ""}`}
                      onClick={() => setPaymentMethod("alipay")}
                    >
                      <span className="muse-alipay" aria-hidden="true">支</span>
                      <span>支付宝</span>
                      {paymentMethod === "alipay" && <Check size={13} strokeWidth={2.8} className="muse-method-check" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={paymentMethod === "wechat"}
                      className={`muse-method-pill is-wechat${paymentMethod === "wechat" ? " is-active" : ""}`}
                      onClick={() => setPaymentMethod("wechat")}
                    >
                      <span className="muse-wechat" aria-hidden="true"><MessageCircle size={13}/></span>
                      <span>微信支付</span>
                      {paymentMethod === "wechat" && <Check size={13} strokeWidth={2.8} className="muse-method-check" aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              </div>
              {refContact && <SupportContact contact={refContact}/>}
              <div className="muse-agreement">
                <label><input type="checkbox" checked={accepted} onChange={event => { setAccepted(event.target.checked); setError(""); }} />
                  <span className="muse-checkbox-art">{accepted && <Check size={11} strokeWidth={3}/>}</span><span>我已阅读并同意</span></label>
                <button type="button" onClick={() => setDialog("terms")}>购买须知</button>
              </div>
              {error && <p className="muse-error" role="alert">{error}</p>}
              <div className="muse-order-total">
                <div><span>{isVibePayCheckout ? "商品合计" : "商品合计（另加 0～9 分订单尾数）"}</span><small>{quantity > 1 ? `¥${formatMoney(amountCents)} × ${quantity} 份 · 一次付清` : isGemini || product === "gmail" || product === "mail" || usesPlan ? "核款后邮箱交付" : isToken ? "仅充值 Token，不含账号" : isLimited ? "绝版号 · 账号 + 30 次充值 CDK" : "含成品账号与 10亿 Token"}</small></div>
                <strong><span>¥</span>{formatMoney(amountCents * quantity + feeCents)}</strong>
              </div>
              <button className="muse-primary" type="submit">确认订单 <ArrowRight size={17}/></button>
            </form>
          </> : step === "notice" ? <PurchaseNotice onClose={closeCheckout} support={refContact} vibePayDirect={isVibePayCheckout} title={isGemini ? productTitle + " × " + quantity + " 份 · ¥" + formatMoney(quotedPrice * quantity) : quantity > 1 ? `${productTitle} × ${quantity} 份 · ¥${formatMoney(amountCents * quantity + feeCents)}` : productTitle} terms={purchaseTerms} paymentQrUrl={storeApiUrl(`/api/payment-qr/${paymentMethod}`)} busy={creatingOrder} error={error} onBack={() => setStep("details")} onContinue={createOrder}/> : activeOrder ? <OrderPayment key={activeOrder.id} order={activeOrder} returnedFromAlipay={returnedOrderId === activeOrder.id} autoLaunchVibePay={freshOrderId === activeOrder.id} onBack={closeCheckout} onNotify={notify} onOrderUpdate={updateOrder}/> : null}
          </dialog>
        </section>
      </main>

      {!servicePreview && !checkoutOpen && step==="details" && <SearchContent path={pagePath}/>}
      <footer className="muse-footer">
        <nav aria-label="商城服务">
          <button className="muse-support-link" type="button" onClick={() => window.scrollTo({top: 0})}>
            <ArrowUp size={18} aria-hidden="true"/>
            <span><b>返回顶部</b><small>© 2026 {storeName}</small></span>
          </button>
          <button className="muse-support-link" type="button" aria-haspopup="dialog"
            onClick={() => { setRequestText(""); setRequestError(""); requestId.current = ""; setDialog("request"); }}>
            <MessageCircle size={18} aria-hidden="true"/>
            <span><b>点击联系</b><small>没有想要的？告诉我们</small></span>
          </button>
          <div className="muse-footer-support">
            <button className="muse-support-link" type="button" aria-haspopup="dialog" onClick={() => setDialog("support")}>
              <Headset size={18} aria-hidden="true"/>售后<ArrowUpRight size={13} aria-hidden="true"/>
            </button>
            <SupportGroup />
          </div>
        </nav>
      </footer>

      {dialog && <dialog ref={dialogRef} className="muse-dialog" aria-labelledby="muse-dialog-title" onCancel={() => setDialog(null)} onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setDialog(null);
      }}>
          <button className="muse-dialog-x" type="button" aria-label="关闭" onClick={() => setDialog(null)}><X size={18}/></button>
          {dialog === "request" ? <>
            <h2 id="muse-dialog-title">没有想要的商品？</h2><p className="muse-dialog-subtitle">告诉我们你想购买什么，无需填写联系方式。</p>
            <form onSubmit={async event => { event.preventDefault(); if (requestBusy || !requestText.trim()) return; setRequestBusy(true); setRequestError(""); requestId.current ||= crypto.randomUUID(); try { const response = await fetch(storeApiUrl("/api/product-request"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: requestId.current, message: requestText.trim() }) }); if (!response.ok) throw new Error("发送失败，请稍后再试"); setDialog(null); notify("已收到你的需求，谢谢！"); } catch { setRequestError("发送失败，请稍后再试"); } finally { setRequestBusy(false); } }}>
              <textarea aria-label="想要的商品" required maxLength={1000} rows={5} placeholder="例如：Grok 订阅" value={requestText} onChange={event => setRequestText(event.target.value)} style={{width:"100%"}}/>{requestError && <p className="muse-error" role="alert">{requestError}</p>}<button className="muse-primary" disabled={requestBusy}>{requestBusy ? "发送中…" : "提交需求"}</button>
            </form>
          </> : dialog === "terms" ? <>
            <h2 id="muse-dialog-title">购买须知</h2>
            <p className="muse-dialog-subtitle">{productTitle}</p>
            {refContact && <SupportContact contact={refContact}/>}
            <ul className="muse-terms-list">{purchaseTerms.map(item => <li key={item.title}><strong>{item.title}</strong><p>{item.body}</p></li>)}</ul>
            <button className="muse-primary" type="button" onClick={() => setDialog(null)}>关闭</button>
          </> : dialog === "support" ? <>
            <h2 id="muse-dialog-title">联系支持</h2>
            <div className="muse-group-row"><strong>售后</strong><SupportGroup /></div>
            {contact ? <SupportContact contact={contact}/> : <><p className="muse-dialog-subtitle">复制 QQ 号，在 QQ 中搜索添加</p>
            <p className="muse-support-number">QQ：{supportQQ}</p>
            <button className="muse-primary" type="button" onClick={async () => {
              try { await navigator.clipboard.writeText(supportQQ); setDialog(null); notify("QQ 号已复制"); }
              catch { notify("请选中 QQ 号手动复制"); }
            }}>复制 QQ 号</button></>}
          </> : <>
            <h2 id="muse-dialog-title">{savedOrders.length > 0 ? "本机订单与邮箱查单" : "邮箱查订单"}</h2>
            {savedOrders.length > 0 ? <DeviceSavedOrders savedOrders={savedOrders} initialOrders={orders} onOpen={openOrder} onError={setOrderError}/> : <RecentOrders orders={orders} onOpen={openOrder}/>}
            <div className={savedOrders.length > 0 ? "history-alt" : undefined}>
              {savedOrders.length > 0 && <h3 className="history-section-title">跨设备邮箱验证查单</h3>}
              <EmailOrders/>
            </div>
            <details className="history-alt"><summary>用订单码或订单编号查询</summary>
            <form className="muse-order-lookup" onSubmit={queryOrder}>
              <label htmlFor="muse-order-number">4 位订单码 / 订单编号</label>
              <input id="muse-order-number" placeholder="填写订单编号（M...）或 4 位订单码" maxLength={220} autoComplete="off" autoCapitalize="off" spellCheck={false} value={orderNumber} onChange={event => { setOrderNumber(event.target.value); setOrderSummary(null); }}/>
              <p>4 位码可打开本机保存的订单。换设备后，请验证邮箱或粘贴订单链接。完整订单号可查状态。</p>
              <button className="muse-primary" type="submit" disabled={queryingOrder}>{queryingOrder ? "查询中…" : "查询订单"} <ArrowRight size={16}/></button>
            </form>
            </details>
            {orderError && <p className="muse-error" role="alert">{orderError}</p>}
            {orderSummary?.status === "complete" && <DeliveryNotice code={orderSummary.code} title="订单已完成" message="如需查看发货信息，请验证下单邮箱。"/>}
            {orderSummary && <div className="muse-token-notice" role="status"><strong>订单码 {orderSummary.code} · {customerOrderStatus[orderSummary.status]}</strong><p>{orderSummary.title} · ¥{formatMoney(orderSummary.amountCents)}</p><p>如需查看发货内容，请在上方验证下单邮箱。{!orderSummary.support && "需要协助请联系 QQ："+supportQQ+"。"}</p>{orderSummary.support && <SupportContact contact={orderSummary.support}/>} </div>}
          </>}
      </dialog>}
      {notification && <div className="muse-toast" role="status">{notification}</div>}
    </div>
  );
}
