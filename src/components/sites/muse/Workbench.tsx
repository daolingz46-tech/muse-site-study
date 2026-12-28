"use client";
import { token30Key, token30Title } from "@/lib/products";
import { AdminSecurity, passkeyLogin } from "./AdminSecurity";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import "./goods-panel.css";
import { sendCustomerReply } from "./customer-reply";
import { ApiError, adminRequest } from "./admin-request";
import { validDeliveryAddress } from "@/lib/delivery-address";
import { byDisplayOrder, byTierOrder, displaySection, hasTierProducts, tierLabel, type DisplayOrder } from "@/lib/catalog-order";
import type { EditableProduct } from "./ProductManager";
import { ProductStockDialog } from "./ProductStockDialog";
import { Eye, EyeOff, BookOpen, LayoutGrid, Boxes, Coins, Bot, Sparkles, Package, Store, Warehouse, PackagePlus, ShoppingCart, KeyRound, SlidersHorizontal, ArrowUpDown, GripVertical, ChevronRight, ArrowUpRight, Download, LockKeyhole, ClipboardList, RefreshCw, Search, X, Bell, Monitor, TriangleAlert, ChevronDown, Mail, ImagePlus, Trash2, ArrowUp, ArrowDown, Plus, ShieldCheck, Copy } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { formatMoney, storeName } from "./catalog";
import { storeApiUrl } from "./store-api";
import "./workbench.css";
import {TrafficPanel,OrderTraffic} from "./TrafficPanel";
import dynamic from "next/dynamic";
import { WorkspaceTools, useWorkspaceView, WorkspaceView } from "./WorkspaceView";
import { OrderOverview, OwnerHeader, type OrderSummary } from "./OwnerNavigation";
import { DailyProfit, type ProfitDay } from "./DailyProfit";
import { platformLabel, reportedSources, trafficEvidence } from "@/lib/traffic";
import { SkinEditor } from "./SkinEditor";
import { AnnouncementEditor } from "./AnnouncementEditor";
import { storeTabs, orderedTabs } from "@/lib/store-tabs";
import { defaultAnnouncement, normalizeAnnouncement, type SiteAnnouncement } from "@/lib/announcement";
import "./owner-workbench.css";

const PartnerApplications = dynamic(() => import("./PartnerApplications").then(mod => mod.PartnerApplications));

const AgentManagement = dynamic(() => import("./AgentManagement").then(mod => mod.AgentManagement), {
  loading: () => <p role="status">正在读取代理信息…</p>,
});

const ProductEditor = dynamic(() => import("./ProductManager").then(mod => mod.ProductEditor), {
  loading: () => <p role="status">正在加载商品编辑器…</p>,
});

function needsInvite(order: AdminOrder) {
  return order.product === "muse-token" && order.title !== token30Title;
}

type AdminOrder = {
  christmasGift?: number | null;
  partnerGift?: number | null;
  sourceNote?:string;
  upstreamEnabled?:boolean|null;
  id: string; code: string; product: "muse" | "muse-token" | "gpt" | "partner"; title: string;
  amountCents: number; quantity?: number; target: string; method: "wechat" | "alipay";
  status: string; createdAt: number; reportedAt: number | null;
  paidAt: number | null; canCancelConfirmation?: number;
  manualMailStatus?: string | null; manualAttempt?: string | null;
  reference: string | null; emailSentAt?: number | null; emailSendCount?: number;
  selfReason?: "session" | "email" | null; selfPromoter?:string|null;
  agentId?: string | null; agentName?: string | null; commissionCents?: number | null; commissionRuleVersion?: number | null; commissionControlState?: string | null;
  supplierState?: string | null; supplierTradeNo?: string | null; costGoodsNo?: string | null; costSupplierName?: string | null; costCents?: number | null; costSource?: string | null;
  contactEmail?: string | null; contactedAt?: number | null; supplierPlan?: string | null; supplierProvider?: string | null;
};
type Result = { orders: AdminOrder[]; count: { total: number }; page: number;
  stamp?: number; summary: OrderSummary; business?: Pick<OrderSummary,"total"|"completed"|"revenueCents"|"todayCents">; dailyProfit?: ProfitDay[] };
type Visit = { campaign?:string; referral?:number; reportedSource?:string; evidence?:string; platform?: string; channel?: string; page: string; source: string; device: string; createdAt: number };
type VisitResult = { summary: { total: number; today: number; last7Days: number }; recent: Visit[] };
type TutorialBlock = { type: "text"; content: string } | { type: "image"; url: string; caption: string };
type Tutorial = { title: string; blocks: TutorialBlock[]; updatedAt: number | null };
type DeliveryFile = { id: string; name: string; mime: string; size: number; uploadedBytes: number };
const saleLabels = {normal:"正常销售",soldOut:"已售罄",paused:"暂停销售"};
type SaleState = keyof typeof saleLabels;
type CatalogProduct = { promotion?: {label:string;endsAt:number;priceCents?:number}; sourceNote?:string; saleState?: SaleState; editable?: EditableProduct; key: string; category: string; title: string; priceCents?: number; supplier?: string | null; sales: number;
  fulfillment: "leadxus" | "manual" | "recharge" | "inventory";
  batches: StockBatch[];
  inventory: { available: number; priced: number; total:number; low: number | null; high: number | null } | null;
  upstreamEnabled?:boolean|null;
  provisionalUnitCents?: number|null;
  fixedCost?: boolean;
  lastCost: { cents: number; recordedAt: number | null } | null;
};
type StockItem = { variantId?:string; productAvailable?:boolean; variantAvailable?:boolean; goodsNo:string; name:string; priority:string; stock:number|null; quoteQuantity:number; quoteMessage?:string; available?:boolean; usd?:string | null; };
type CatalogQuotes = { items: (StockItem & { unitPrice: number | null; total: number | null; balanceEnough?: boolean | null })[] };
type StockResults = Record<string, CatalogQuotes["items"] | null>;
const missingStockMessages = new Set(["商品已下架","该商品已下架","商品不存在","该商品不存在","商品不存在或已下架","货源商品不存在或已下架","商品已售罄","该商品已售罄","库存不足","商品库存不足","商品无库存","商品已删除"]);
function stockState(item:StockItem): "missing" | "unknown" | "available" | "disabled" {
  if (item.available === true) return "available";
  if (typeof item.stock === "number") return item.stock < item.quoteQuantity ? "missing" : "available";
  if (item.available === false && item.usd) return "disabled";
  return missingStockMessages.has(item.quoteMessage || "") ? "missing" : "unknown";
}
const catalogIcons: Record<string, string> = { Claude: "/sites/muse/claude.svg", Gmail: "/sites/muse/gmail-mark.png", "Mail.com": "/sites/muse/mail-com.svg", "GPT 接码": "/sites/muse/openai-mark.svg", Gemini: "/sites/muse/gemini.svg", GPT: "/sites/muse/openai-mark.svg", Muse: "/sites/muse/muse-logo.svg", "Muse Token": "/sites/muse/muse-logo.svg" };
const labels: Record<string, string> = { pending: "待付款", reported: "待核实到账", processing: "待交付", complete: "已完成", expired: "已超时", cancelled:"已取消" };
const visitSourceLabels: Record<string, string> = { direct: "直接或未识别来源", wechat: "微信", search: "搜索引擎", social: "社交平台", external: "其他网站" };
const visitDeviceLabels: Record<string, string> = { mobile: "手机", tablet: "平板", desktop: "电脑" };
function date(value: number | null) { return value ? new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Shanghai" }).format(value) : "—"; }
function pushKeyBytes(key: string) {
  const decoded = atob(key.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - key.length % 4) % 4));
  return Uint8Array.from(decoded, char => char.charCodeAt(0));
}
type ManualTemplate = Tutorial & {enabled:boolean};
const starterTemplate: ManualTemplate = {
  title:"GPT Plus 使用与售后说明", updatedAt:null, enabled:true,
  blocks:[
    {type:"text",content:"使用前请先核对订单商品和页面显示的优惠。如未显示约定优惠，或已有生效中的订阅，请暂停操作并联系客服。"},
    {type:"text",content:"售后说明\n请提供订单号、能否正常登录及遇到问题的步骤。截图请遮挡个人信息、密码和验证码。"},
  ]
};

function api(path: string, input?: unknown, timeoutMs?: number) {
  return adminRequest(storeApiUrl(`/api/admin/${path}`), path, input, timeoutMs);
}
function NavigationEditor() {
  const [tabs,setTabs]=useState<readonly typeof storeTabs[number][] | null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const load=useCallback(async()=>{
    try {
      const data=await api("navigation");
      setTabs(orderedTabs(data.tabs) ?? storeTabs);
      setMessage("");
    } catch {setMessage("分类顺序读取失败，请重试");}
  },[]);
  useEffect(()=>{
    const timer=window.setTimeout(()=>void load(),0);
    return ()=>window.clearTimeout(timer);
  },[load]);
  function move(from:number,to:number) {
    if(!tabs || to<0 || to>=tabs.length) return;
    const next=[...tabs];
    next.splice(to,0,...next.splice(from,1));
    setTabs(next);
    setMessage("顺序已调整，保存后生效");
  }
  async function save() {
    if(!tabs || busy) return;
    setBusy(true);
    try {
      await api("navigation",{tabs:tabs.map(t=>t.id)});
      setMessage("已保存，刷新商城即可看到新顺序");
    } catch {setMessage("保存失败，请重试");}
    finally {setBusy(false);}
  }
  return <section className="wb-visitors">
    <div className="wb-visitor-heading">
      <div><h2>商城分类排序</h2><p>按编号从左到右显示，手机和电脑同步。商品链接保持不变。</p></div>
      <button className="wb-primary" disabled={busy} onClick={()=>void (tabs?save():load())}>{busy?"保存中…":tabs?"保存顺序":"重新读取"}</button>
    </div>
    <div className="store-sort">{tabs?.map((tab,i)=><div key={tab.id}>
      <strong>{i+1}. {tab.label}</strong>
      <button type="button" aria-label={tab.label+"左移"} disabled={!i || busy} onClick={()=>move(i,i-1)}>← 左移</button>
      <button type="button" aria-label={tab.label+"右移"} disabled={i===tabs.length-1 || busy} onClick={()=>move(i,i+1)}>右移 →</button>
    </div>)}</div>
    {message && <p role="status">{message}</p>}
  </section>;
}

export function Workbench() {
  const [showPassword,setShowPassword]=useState(false);
  const [stockFailed,setStockFailed]=useState(false);
  const [syncing,setSyncing]=useState(false);
  const [updated,setUpdated]=useState("");
  const [auth, setAuth] = useState<"loading" | "login" | "ready">("loading");
  const [factor,setFactor]=useState("");
  const [factors,setFactors]=useState(false);
  const [sms, setSms] = useState<boolean | null>(null);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  const [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const { view, navigate: showSection, link } = useWorkspaceView([
    "orders", "goods", "stats", "settings", "agent-list", "partner-applications", "agent-rules", "commission-review", "payout-review",
  ] as const);
  const section = view === "partner-applications" || view === "agent-rules" || view === "commission-review" || view === "payout-review" ? "agent-list" : view;
  function filterOrders(value: string) {
    setTelegramRef("");
    setStatus(value);
    setSearch("");
    setQuery("");
    setPage(0);
  }
  const [applications,setApplications]=useState<number|null>(0);
  const [pendingPayouts,setPendingPayouts]=useState(0);
  const refreshCounts=useCallback(async()=>{
    const counts=await api("withdrawal-count");
    setPendingPayouts(counts.count);
    setApplications(counts.applications ?? null);
  },[]);
  useEffect(()=>{
    if (auth!=="ready") return;
    let loading=false;
    const refresh=()=>{
      if (document.hidden || loading) return;
      loading=true;
      void refreshCounts().catch(()=>{}).finally(()=>{loading=false;});
    };
    refresh();
    const timer=window.setInterval(refresh,10000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[auth,refreshCounts]);
  const [result, setResult] = useState<Result | null>(null), [query, setQuery] = useState(""), [search, setSearch] = useState(""), [status, setStatus] = useState(""), [page, setPage] = useState(0);
  const [telegramRef, setTelegramRef] = useState("");
  useEffect(() => {
    const applyOrderLink = () => {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const order = params.get("order") || "";
      const orderStatus = params.get("status") || "";
      if (/^[0-9a-f]{32}$/.test(order)) {
        setTelegramRef(order);
        setStatus("");
      } else if (["reported", "delivery", "attention"].includes(orderStatus)) {
        setTelegramRef("");
        setStatus(orderStatus);
      } else return;
      setQuery("");
      setSearch("");
      setPage(0);
    };
    const initial = window.setTimeout(applyOrderLink, 0);
    window.addEventListener("hashchange", applyOrderLink);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener("hashchange", applyOrderLink);
    };
  }, []);
  const [selected, setSelected] = useState<AdminOrder | null>(null), [checked, setChecked] = useState(false), [reference, setReference] = useState("");
  const [delivery, setDelivery] = useState({ email: "", password: "", codeUrl: "" }), [actionError, setActionError] = useState("");
  const [securityNotice, setSecurityNotice] = useState("");
  useEffect(() => {
    if (auth !== "ready") return;
    let active = true;
    const check = async () => {
      if (document.hidden) return;
      try {
        const {login,purchase} = await api("security-notices");
        if (active) setSecurityNotice([
          login >= 5 ? `后台登录失败 ${login} 次，请核实是否为本人操作` : "",
          purchase > 0 ? `采购保护已拦截 ${purchase} 次，请核对预算和订单状态，避免重复采购` : "",
        ].filter(Boolean).join("。"));
      } catch { if (active) setSecurityNotice("安全提醒暂时无法更新"); }
    };
    void check();
    const timer = window.setInterval(check,60000);
    document.addEventListener("visibilitychange",check);
    return () => { active=false; window.clearInterval(timer); document.removeEventListener("visibilitychange",check); };
  }, [auth]);
  const [alert, setAlert] = useState(""), [desktopAlerts, setDesktopAlerts] = useState(false), [soundEnabled, setSoundEnabled] = useState(false);
  const [settingsTab,setSettingsTab] = useState(() => {
    const tab = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    return tab === "security" || tab === "alerts" || tab === "skin" ? tab : "announcement";
  });
  const [settingsRetry,setSettingsRetry]=useState(0);
  const [tutorialFailed,setTutorialFailed]=useState(false);
  const [announcementFailed,setAnnouncementFailed]=useState(false);
  const [visitsFailed,setVisitsFailed]=useState(false);
  const [visits, setVisits] = useState<VisitResult | null>(null);
  const [bridgeUrl, setBridgeUrl] = useState(""), [bridgeResult, setBridgeResult] = useState(""), [bridgeBusy, setBridgeBusy] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [attachmentReady, setAttachmentReady] = useState<boolean | null>(null);
  const [emailTestBusy, setEmailTestBusy] = useState(false);
  const [tutorial, setTutorial] = useState<Tutorial | null>(null);
  const [announcement, setAnnouncement] = useState<SiteAnnouncement | null>(null);
  const [mailNote,setMailNote] = useState("");
  const [mailOrder, setMailOrder] = useState<AdminOrder | null>(null), [card, setCard] = useState(""), [includeTutorial, setIncludeTutorial] = useState(true);
  const [mailSources, setMailSources] = useState<{goodsNo: string; instructions: string}[]>([]);
  const [ledger,setLedger]=useState<PlusLedger|null>(null);
  const [ledgerBusy,setLedgerBusy]=useState(false);
  const [guideLoading,setGuideLoading]=useState(false);
  const [extraCost,setExtraCost]=useState("");
  const stockIds=ledger?.items.map(item=>item.id).join(",") || "";
  const stockCost=ledger?.items.reduce((sum,item)=>sum+item.cost,0) ?? 0;
  const extraCents=parseCost(extraCost);
  const [quickGuide,setQuickGuide] = useState<ManualTemplate|null>(null);
  const [guideChoice,setUseGuide] = useState<boolean|null>(null);
  const [guideError,setGuideError] = useState(false);
  const [mailGoodsNo, setMailGoodsNo] = useState(""), [mailInstructions, setMailInstructions] = useState("");
  const useGuide=guideChoice ?? (!!stockIds && !!quickGuide && !mailGoodsNo);
  const [externalOrder, setExternalOrder] = useState<AdminOrder | null>(null), [externalNote, setExternalNote] = useState(""), [externalChecked, setExternalChecked] = useState(false), [externalBusy, setExternalBusy] = useState(false), [externalError, setExternalError] = useState("");
  const externalDialog = useRef<HTMLDialogElement>(null);
  const [costOrder,setCostOrder]=useState<AdminOrder|null>(null), [costGoods,setCostGoods]=useState(""), [costSupplier,setCostSupplier]=useState(""), [costValue,setCostValue]=useState(""), [costError,setCostError]=useState(""), [costBusy,setCostBusy]=useState(false);
  const costDialog=useRef<HTMLDialogElement>(null);
  function openCost(order:AdminOrder,goods="") {setCostGoods(goods || order.costGoodsNo || "");setCostSupplier(order.costSupplierName || "");setCostValue(order.costCents == null ? "" : (order.costCents/100).toFixed(2));setCostError("");setCostOrder(order);}
  async function saveCost(event:FormEvent) {event.preventDefault();if(!costOrder||costBusy)return;setCostBusy(true);setCostError("");try {if(!/^\d+(?:\.\d{1,2})?$/.test(costValue.trim())) throw new Error("请输入正确的实际成本，最多两位小数");await api("order-cost",{id:costOrder.id,goodsNo:costGoods.trim(),supplierName:costSupplier.trim(),costCents:Math.round(Number(costValue)*100)});setCostOrder(null);await load();}catch(e){setCostError(e instanceof Error?e.message:"保存失败");}finally{setCostBusy(false);}}

  const [mailFiles, setMailFiles] = useState<DeliveryFile[]>([]), [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [confirmFollowup,setConfirmFollowup]=useState(false);
  const [loadingMailFiles, setLoadingMailFiles] = useState(false);
  const [removingFile, setRemovingFile] = useState(false);
  const [mailBusy, setMailBusy] = useState(false), [mailError, setMailError] = useState("");
  const [supplierBusy, setSupplierBusy] = useState("");
  const [supplierFeedback, setSupplierFeedback] = useState<{ orderId: string; message: string; kind: "success" | "error" } | null>(null);
  const [contactOrder, setContactOrder] = useState<AdminOrder | null>(null), [contactMessage, setContactMessage] = useState(""), [contactError, setContactError] = useState(""), [contactBusy, setContactBusy] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{ orderId: string; message: string } | null>(null);
  const [copyFeedback,setCopyFeedback]=useState<{orderId:string;message:string}|null>(null);
  async function copyOrderText(order:AdminOrder, text:string, label:string) {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
      else {
        const field=document.createElement("textarea"); field.value=text; field.setAttribute("readonly",""); field.style.position="fixed"; field.style.opacity="0";
        document.body.appendChild(field); field.select();
        try { if (!document.execCommand("copy")) throw new Error("copy_failed"); } finally { field.remove(); }
      }
      setCopyFeedback({orderId:order.id,message:`${label}已复制`});
    } catch { setCopyFeedback({orderId:order.id,message:"复制失败，请长按或选中文字手动复制"}); }
  }
  function copyOrder(order:AdminOrder) {
    const data=[`订单码：${order.code}`,`订单号：${order.id}`,`商品：${order.title}`,`${needsInvite(order) ? "邀请码" : "收件邮箱"}：${order.target}`,...(needsInvite(order) && order.contactEmail ? [`联系邮箱：${order.contactEmail}`] : []),`订单金额：¥${formatMoney(order.amountCents)}`,`支付方式：${order.method === "wechat" ? "微信" : "支付宝"}`,`订单状态：${labels[order.status] || order.status}`,`下单时间：${date(order.createdAt)}`,...(order.reference ? [`支付交易号：${order.reference}`] : [])];
    void copyOrderText(order,data.join("\n"),"本单信息");
  }

  const [otherBatches, setOtherBatches] = useState<StockBatch[]>([]);
  const [historyOrder, setHistoryOrder] = useState<AdminOrder | null>(null);
  const [timelineOrder, setTimelineOrder] = useState<AdminOrder | null>(null);
  const [catalog, setCatalog] = useState<CatalogProduct[]>([]);
  const [inactive, setInactive] = useState<EditableProduct[]>([]);
  const [stockResults,setStockResults] = useState<StockResults>({});
  const [stockBusy,setStockBusy] = useState(false);
  const [stockCheckedAt,setStockCheckedAt] = useState<number|null>(null);
  const catalogRevision=useRef(0);
  const pendingQuotes = useRef(new Map<string, Promise<CatalogQuotes>>());
  const loadCatalogQuotes = useCallback((key: string) => {
    const pending = pendingQuotes.current.get(key);
    if (pending) return pending;
    const request: Promise<CatalogQuotes> = api("catalog-suppliers", { key }, 25000).finally(() => {
      pendingQuotes.current.delete(key);
    });
    pendingQuotes.current.set(key, request);
    return request;
  }, []);
  const refreshStock = useCallback(async () => {
    // Catalog edits must be visible even while earlier supplier quotes are pending.
    const revision=++catalogRevision.current;
    setStockBusy(true);
    try {
      const data: {displayOrder?:DisplayOrder;products:CatalogProduct[]; inactive?:EditableProduct[]; otherBatches:StockBatch[]} = await api("catalog");
      if (revision!==catalogRevision.current) return;
      if (!Array.isArray(data.products)) throw new Error("未能读取商品目录");
      setStockFailed(false);setCatalog(sortCatalog(data.products,data.displayOrder ?? {})); setInactive(data.inactive ?? []); setOtherBatches(data.otherBatches ?? []);
      const entries=await Promise.all(data.products.filter(item=>item.fulfillment === "leadxus").map(async item=>{
        try { const result = await loadCatalogQuotes(item.key); return [item.key,Array.isArray(result.items) && result.items.length ? result.items : null] as const; }
        catch { return [item.key,null] as const; }
      }));
      if (revision!==catalogRevision.current) return;
      setStockResults(Object.fromEntries(entries)); setStockCheckedAt(Date.now());
    } catch (cause) {
      if (revision!==catalogRevision.current) return;
      if(cause instanceof ApiError && [401,403].includes(cause.status)){setCatalog([]);setInactive([]);setOtherBatches([]);}
      setStockFailed(true);setStockResults({});setStockCheckedAt(null);
    } finally {
      if (revision===catalogRevision.current) setStockBusy(false);
    }
  }, [loadCatalogQuotes]);
  useEffect(() => {
    if (auth !== "ready" || section !== "goods") return;
    const refresh = () => { if (!document.hidden) void refreshStock(); };
    const initial = window.setTimeout(refresh, 0);
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [auth, section, refreshStock]);
  const [choiceKey, setChoiceKey] = useState("");
  const catalogChoice = catalog.find(item => item.key === choiceKey);
  const sources = catalogChoice && stockResults[choiceKey]?.filter(item => item.goodsNo === catalogChoice.supplier);
  const catalogSources = sources?.length ? { items: sources } : null;
  const catalogError = !catalogSources && !stockBusy ? "暂时无法获取货源报价，请重试。" : "";
  const catalogDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (catalogChoice && !catalogDialog.current?.open) catalogDialog.current?.showModal();
  }, [catalogChoice]);
  function closeCatalog() { setChoiceKey(""); }

  const contactDialog = useRef<HTMLDialogElement>(null);
  const mailPicker=useRef<HTMLInputElement>(null);
  const [draggingFiles,setDraggingFiles]=useState(false);
  const uploads=useRef<{file:File;url:string;progress:number}[]>([]);
  const [uploadRows,setUploadRows]=useState<typeof uploads.current>([]);
  const uploadingFile=uploadRows.length>0;
  const [mailSuccess, setMailSuccess] = useState<{code: string; to: string} | null>(null);
  const [pushEndpoint, setPushEndpoint] = useState("");
  const [securityPush,setSecurityPush] = useState<boolean|null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null), mailDialog = useRef<HTMLDialogElement>(null), sequence = useRef(0);
  const knownOrders = useRef<Map<string, string> | null>(null);
  const ordersStamp = useRef<number | null>(null);
  const alertAudio = useRef<HTMLAudioElement | null>(null);
  const playDing = useCallback(() => {
    const audio=alertAudio.current;
    if (!audio) return;
    audio.currentTime=0;
    void audio.play().then(()=>setSoundEnabled(true)).catch(()=>{setSoundEnabled(false);setAlert("请在订单工作台点击“开启提示音”，允许浏览器播放提醒。");});
  }, []);
  useEffect(()=>{
    if(auth !== "ready") return;
    const audio=new Audio("/admin/order-alert.mp3"); audio.preload="auto"; alertAudio.current=audio;
    let active=true;
    void audio.play().then(()=>{if(active)setSoundEnabled(true);}).catch(()=>{if (active) setSoundEnabled(false);});
    return ()=>{active=false;audio.pause();alertAudio.current=null;};
  },[auth]);
  const livePartners=useRef(false);
  const ownerAccess=applications!==null;
  useEffect(()=>{
    if(auth!=="ready" || !ownerAccess || typeof WebSocket==="undefined") return;
    const url=new URL(storeApiUrl("/api/admin/partner-events"),location.href);
    url.protocol=url.protocol==="https:"?"wss:":"ws:";
    const messages:Record<string,string>={
      created:"收到合伙人订单，等待支付宝核款。",
      reservation:"收到 API 合伙人预约，请查看合伙人申请。",
      activated:"合伙人已付款，权益已生效。",
      onboarding:"API 合伙人已付款，请联系对方安排接入。",
      processing:"合伙人已收款，开通待确认，请查看订单。",
      upgraded:"合伙人升级成功，新分成比例已生效。",
      review:"合伙人账号已开通，请在申请记录查看邮件状态。",
      mailFailed:"激活邮件发送失败，请在合伙人申请中补发。",
    };
    let socket:WebSocket|undefined, timer:number, stopped=false, retry=1000;
    const connect=()=>{
      if(stopped) return;
      const channel=new WebSocket(url);
      socket=channel;
      channel.onopen=()=>{
        livePartners.current=true;
        retry=1000;
        // Renew authorization even if this tab stays open all day.
        timer=window.setTimeout(()=>channel.close(),285000);
        window.dispatchEvent(new Event("partner-update"));
      };
      channel.onmessage=({data})=>{
        if(stopped || typeof data!=="string" || (data!=="mail" && !Object.hasOwn(messages,data))) return;
        if(data==="mail") setAlert("激活邮件已发送。");
        else {
          setAlert(messages[data]);
          playDing();
          if(typeof Notification!=="undefined" && Notification.permission==="granted"){
            try {new Notification("合伙人提醒",{body:messages[data]});} catch { /* System push remains available. */ }
          }
        }
        window.dispatchEvent(new Event("partner-update"));
        void refreshCounts().catch(()=>{});
      };
      channel.onclose=()=>{
        if(stopped) return;
        livePartners.current=false;
        window.clearTimeout(timer);
        timer=window.setTimeout(connect,retry);
        retry=Math.min(30000,retry*2);
      };
    };
    connect();
    return ()=>{
      stopped=true;
      livePartners.current=false;
      window.clearTimeout(timer);
      socket?.close();
    };
  },[auth,ownerAccess,playDing,refreshCounts]);
  const onFirstPage = !telegramRef && !search && !status && page === 0;
  const notifyOrders = useCallback((data: Result) => {
    const current = new Map(data.orders.map(order => [order.id, order.status]));
    if (knownOrders.current === null) { knownOrders.current = current; return; }
    const fresh = data.orders.filter(order => !knownOrders.current?.has(order.id) &&
      !(livePartners.current && order.product==="partner"));
    const completed=!livePartners.current && data.orders.find(order=>order.product==="partner" &&
      order.status==="complete" && knownOrders.current?.has(order.id) && knownOrders.current.get(order.id)!=="complete");
    const newlyReported = data.orders.filter(order => order.status === "reported" && knownOrders.current?.has(order.id) && knownOrders.current.get(order.id) !== "reported");
    knownOrders.current = current;
    if (completed) {
      setAlert(completed.title+" · 已开通");
      playDing();
      return true;
    }
    if (fresh.length || newlyReported.length) {
      const message = fresh.length === 1 ? `新订单 ${fresh[0].code}${fresh[0].status === "reported" ? " 已反馈付款，请核实" : "，请留意付款"}`
        : fresh.length > 1 ? `收到 ${fresh.length} 笔新订单，请查看工作台`
        : newlyReported.length === 1 ? `订单 ${newlyReported[0].code} 已反馈付款，请核实`
        : `有 ${newlyReported.length} 笔订单已反馈付款，请核实`;
      setAlert(message);
      playDing();
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try { new Notification("Muse 商店订单提醒", { body: message, tag: (fresh[0] || newlyReported[0]).id }); } catch { /* iPhone uses service worker push notifications. */ }
      }
      return true;
    }
  }, [playDing]);
  const orderPath = `orders?q=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}&page=${page}${telegramRef ? `&telegramRef=${telegramRef}` : ""}${section === "stats" ? "&days=30" : ""}`;
  const [displayedPath, setDisplayedPath] = useState("");
  const refreshing = displayedPath !== orderPath;
  const load = useCallback(async () => {
    const current = ++sequence.current;
    setSyncing(true);
    try {
      const data: Result = await api(orderPath);
      if (current !== sequence.current) return;
      if (onFirstPage) notifyOrders(data);
      setUpdated(new Date().toLocaleTimeString("zh-CN",{hour12:false}));
      ordersStamp.current=data.stamp ?? null;
      setDisplayedPath(orderPath);
      setResult(data); setAuth("ready"); setError("");
    } catch (e) {
      if (current !== sequence.current) return;
      if (e instanceof ApiError && e.status === 401) { ordersStamp.current=null; knownOrders.current = null; setAuth("login"); setResult(null); setSelected(null); setError(""); }
      else setError(e instanceof Error ? e.message : "连接失败，请稍后重试");
    } finally {if(current===sequence.current)setSyncing(false);}
  }, [orderPath, onFirstPage, notifyOrders, setResult, setAuth, setError, setSelected]);
  const signedOut = auth === "login";
  useEffect(() => {
    if (signedOut) return;
    let active = true, busy = false;
    let lastFull = 0;
    const refreshOrders = async (force: boolean) => {
      try {
        if (!force && Date.now()-lastFull < 60000) {
          const change: {stamp:number} = await api("orders-updated");
          if (!active || (typeof change.stamp==="number" && change.stamp===ordersStamp.current)) return;
        }
        if (!onFirstPage) {
          const latest: Result = await api("orders?page=0");
          if (active) notifyOrders(latest);
        }
      } catch {
        // Let the normal list request handle login expiry and connection errors.
        ordersStamp.current = null;
      }
      if (!active) return;
      lastFull = Date.now();
      await load();
    };
    const refresh = async (force = false) => {
      if (!active || document.hidden || busy) return;
      busy = true;
      try { await refreshOrders(force); } finally { busy = false; }
    };
    const visible = () => void refresh(true);
    const initial = window.setTimeout(visible, 0);
    window.addEventListener("online", visible);
    window.addEventListener("partner-update",visible);
    const timer = window.setInterval(() => void refresh(false), 5000);
    document.addEventListener("visibilitychange", visible);
    return () => { active = false; window.removeEventListener("online", visible); window.removeEventListener("partner-update",visible); window.clearTimeout(initial); window.clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [load, notifyOrders, onFirstPage, signedOut]);
  useEffect(() => {
    if (auth !== "ready" || section !== "stats") return;
    let active=true, reading=false;
    const refreshVisits = async () => {
      if (reading || document.hidden) return;
      reading=true;
      try {
        const data:VisitResult=await api("visits");
        if(active){setVisits(data);setVisitsFailed(false);}
      } catch {if(active)setVisitsFailed(true);}
      finally {reading=false;}
    };
    void refreshVisits();
    const timer=window.setInterval(refreshVisits,15000);
    document.addEventListener("visibilitychange",refreshVisits);
    return ()=>{active=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",refreshVisits);};
  }, [auth, section]);
  useEffect(() => {
    if (auth !== "ready") return;
    let active = true;
    void api("email-status").then((data: { configured: boolean; attachments?: boolean }) => { if (active) { setEmailConfigured(data.configured); setAttachmentReady(data.attachments === true); } }).catch(() => {});
    return () => { active = false; };
  }, [auth]);
  useEffect(() => {
    if (auth !== "ready" || section!=="settings") return;
    let active = true;
    void api("tutorial").then((data: Tutorial) => {
      if(active){setTutorial(data);setTutorialFailed(false);}
    }).catch(()=>{if(active)setTutorialFailed(true);});
    void api("announcement").then((data: { announcement?: SiteAnnouncement }) => {
      if(active){setAnnouncement(normalizeAnnouncement(data?.announcement) ?? defaultAnnouncement);setAnnouncementFailed(false);}
    }).catch(()=>{if(active)setAnnouncementFailed(true);});
    return () => { active = false; };
  }, [auth,section,settingsRetry]);
  useEffect(() => {
    if (auth !== "ready" || window.location.origin !== "https://musetoken.store" || !("serviceWorker" in navigator)) return;
    let active = true;
    void navigator.serviceWorker.getRegistration("/admin/").then(registration => registration?.pushManager.getSubscription()).then(subscription => {
      if (!active || !subscription) return;
      setPushEndpoint(subscription.endpoint);
      void api("push-subscribe", { subscription: subscription.toJSON() }).then(data=>{if(active) setSecurityPush(data.security===true);}).catch(()=>{if(active) setPushEndpoint("");});
    }).catch(() => {});
    return () => { active = false; };
  }, [auth]);
  useEffect(() => { if (selected) dialog.current?.showModal(); }, [selected]);
  useEffect(() => {
    if (!mailOrder) return;
    mailDialog.current?.showModal();
    // Discard responses for any dialog that was closed or replaced.
    let active = true;
    if(mailOrder.supplierPlan==="vietnamPlus30" && mailOrder.status!=="complete"){
      void api("plus-stock?id="+encodeURIComponent(mailOrder.id)).then(data=>{
        if(active) setLedger(data);
      }).catch(()=>{if(active)setMailError("备货读取失败，请重新打开订单核对");})
        .finally(()=>{if(active)setLedgerBusy(false);});
    }
    if (mailOrder.product==="gpt" && mailOrder.status!=="complete") {
      void api("manual-template").then(data=>{
        if (active && data?.template?.enabled) setQuickGuide(data.template);
      }).catch(()=>{ if(active) setGuideError(true); }).finally(()=>{if(active)setGuideLoading(false);});
    }
    void api("delivery-files?orderId=" + encodeURIComponent(mailOrder.id)).then((data: {
      sourceNote?:string; files: DeliveryFile[]; sources?: { goodsNo: string; instructions: string }[];
    }) => {
      if (!active) return;
      if (!Array.isArray(data?.files)) throw new Error("附件列表加载失败");
      setMailNote(data.sourceNote ?? "");
      setMailFiles(current=>[...data.files.filter(f=>!current.some(x=>x.id===f.id)),...current]);
      setSelectedFileIds(current=>Array.from(new Set([...data.files.map(f=>f.id),...current])));
      setMailSources(Array.isArray(data.sources) ? data.sources : []);
    }).catch(cause => {
      if (active) setMailError(cause instanceof Error ? cause.message : "附件列表加载失败");
    }).finally(() => { if (active) setLoadingMailFiles(false); });
    return () => { active = false; };
  }, [mailOrder]);
  useEffect(() => { if (contactOrder) contactDialog.current?.showModal(); }, [contactOrder]);
  useEffect(() => { if (externalOrder) externalDialog.current?.showModal(); }, [externalOrder]);
  useEffect(() => { if (costOrder) costDialog.current?.showModal(); }, [costOrder]);
  useEffect(() => {
    if (!signedOut) return;
    let active = true;
    let timer: number | undefined;
    async function resolveMode() {
      try {
        const mode = await api("login-mode");
        if (typeof mode.sms !== "boolean") throw new Error();
        if (active) { setFactors(mode.factors===true); setSms(mode.sms); setError(""); }
      } catch {
        if (!active) return;
        setError("暂时无法读取登录方式，正在重连…");
        timer = window.setTimeout(resolveMode, 3000);
      }
    }
    void resolveMode();
    return () => { active = false; window.clearTimeout(timer); };
  }, [signedOut]);
  async function sendCode() {
    if (sending || busy || cooldown || !phone) return;
    setSending(true); setError("");
    try { await api("login-code", { phone }); setCooldown(60); }
    catch (e) { setError(e instanceof Error ? e.message : "短信发送失败"); }
    finally { setSending(false); }
  }
  async function login(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError("");
    try { await api("login", sms ? { phone, code, factor } : { password }); setFactor(""); setCode(""); setPhone(""); setSms(null); setPassword(""); setShowPassword(false); setAuth("loading"); }
    catch (e) { setError(e instanceof Error ? e.message : "登录失败"); }
    finally { setBusy(false); }
  }
  async function logout() {
    try { await api("logout", {}); ++sequence.current;setSyncing(false); ordersStamp.current=null; knownOrders.current = null; setAuth("login"); setResult(null); }
    catch (e) { setError(e instanceof Error ? e.message : "退出失败"); }
  }
  async function enableDesktopAlerts() {
    if (typeof Notification === "undefined") { setAlert("当前浏览器不支持桌面通知，请保持工作台页面打开"); return; }
    const permission = await Notification.requestPermission();
    setDesktopAlerts(permission === "granted");
    setAlert(permission === "granted" ? "桌面提醒已开启；新付款核实申请会弹出通知" : "浏览器未允许通知；页面内仍会显示新订单提醒");
  }
  async function enableSound() {
    const audio=alertAudio.current;
    if(!audio){setAlert("请先登录工作台");return;}
    try { audio.volume=1;audio.currentTime=0;await audio.play();setSoundEnabled(true);setAlert("订单提示音已开启；工作台打开时，新订单和付款反馈会响铃。"); }
    catch {setSoundEnabled(false);setAlert("声音未开启，请检查手机静音设置后再次点击。");}
  }
  async function enablePhonePush() {
    if (pushBusy) return;
    if (pushEndpoint) {
      setPushBusy(true);
      try { await api("push-test", { endpoint: pushEndpoint }); setAlert("测试推送已发送，请查看手机通知"); }
      catch (cause) { setAlert(cause instanceof Error ? cause.message : "测试推送失败"); }
      finally { setPushBusy(false); }
      return;
    }
    if (window.location.origin !== "https://musetoken.store" || !("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") {
      setAlert("iPhone 请用 Safari 打开 musetoken.store/admin/，分享并添加到主屏幕，再从桌面图标开启推送");
      return;
    }
    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setAlert("请在 iPhone 设置中允许 Muse 工作台发送通知"); return; }
      const { publicKey } = await api("push-key") as { publicKey: string };
      await navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin/" });
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKeyBytes(publicKey) });
      const saved = await api("push-subscribe", { subscription: subscription.toJSON() });
      setSecurityPush(saved.security===true);
      setPushEndpoint(subscription.endpoint);
      setAlert("手机推送已开启。锁屏或关闭工作台后，新订单也会发送系统通知；点此按钮可测试。");
    } catch (cause) { setAlert(cause instanceof Error ? cause.message : "手机推送开启失败，请在 Safari 添加到主屏幕后重试"); }
    finally { setPushBusy(false); }
  }
  async function sendTestEmail() {
    if (emailTestBusy) return;
    setEmailTestBusy(true);
    try { await api("email-test", {}); setAlert("测试邮件已提交发送，请检查收件箱和垃圾邮件"); }
    catch (e) { setAlert(e instanceof Error ? e.message : "测试邮件发送失败"); }
    finally { setEmailTestBusy(false); }
  }
  async function supplierDeliver(order: AdminOrder, directPurchase = false, stockOnly = false) {
    if (supplierBusy) return;
    setSupplierFeedback(null);
    setSupplierBusy(order.id);
    try {
      let quote: {goodsNo:string;supplierName:string;total:number;unitPrice?:number;quantity?:number;inventory?:boolean; usd?:string; micros?:string; variantId?:string}|undefined;
      if (!order.supplierState) quote=await api("supplier-preview",{id:order.id, directPurchase,stockOnly});
      const description=quote?.inventory ? `本次优先使用已导入库存\n货源商：${quote.supplierName}\n货源商品编号：${quote.goodsNo || "待核实"}\n如果库存发生变化，系统将停止并要求重新确认。\n确认向 ${order.product==="muse-token"?order.contactEmail:order.target} 发货 ${order.quantity ?? 1} 份？` : quote ? `货源商：${quote.supplierName}\n货源商品编号：${quote.goodsNo}\n采购总价：${quote.usd ? `$${quote.usd}（参考约 ¥${quote.total.toFixed(2)}）` : `¥${quote.total.toFixed(2)}（含手续费）`}${quote.quantity === 3 && (order.quantity || 1) === 1 ? "\n将采购 3 件：本单发 1 件，其余 2 件入库。" : ""}\n本单发货：${order.quantity ?? 1} 份\n确认已核实收款并向 ${order.product === "muse-token" ? order.contactEmail : order.target} 发货？` : `该订单已有采购记录，将继续查询或发送已采购卡密。确认向 ${order.product === "muse-token" ? order.contactEmail : order.target} 发货？`;
      const reminder = order.supplierPlan === "geminiPro3m" && quote?.usd
        ? "\n兑换入口可能维护或排队，请先确认买家能接受等待。"
        : "";
      if (!window.confirm(description + reminder)) return;
      await api("supplier-deliver", { id: order.id, directPurchase,stockOnly, ...(quote?.inventory ? {expectedInventory:true,expectedGoodsNo:quote.goodsNo} : quote ? {expectedGoodsNo:quote.goodsNo,expectedCents:Math.round(quote.total*100),expectedMicros:quote.micros,expectedVariantId:quote.variantId} : {}) }); setSupplierFeedback({ orderId: order.id, kind: "success", message: "卡密邮件已提交发送。" }); await load();
    }
    catch (cause) { setSupplierFeedback({ orderId: order.id, kind: "error", message: cause instanceof ApiError ? cause.message : "连接中断，发货结果不明。请先刷新订单并核查采购记录，不要重复采购。" }); await load(); }
    finally { setSupplierBusy(""); }
  }
  async function contactBuyer(event: FormEvent) {
    event.preventDefault(); if (!contactOrder || contactBusy) return;
    setContactBusy(true); setContactError("");
    try { await api("contact-buyer", { id: contactOrder.id, message: contactMessage }); setContactFeedback({ orderId: contactOrder.id, message: "沟通邮件已发送，正文见“查看发货内容”。订单状态未改变。" +
        (contactOrder.status==="processing" && !contactOrder.supplierState && !contactOrder.emailSentAt && (contactOrder.product!=="muse-token" || contactOrder.title==="Muse Token · 300亿 Token") ? "如已交付，请点“确认已交付”，无需再采购。" : "") }); setContactOrder(null); await load(); }
    catch (cause) { setContactError(cause instanceof Error ? cause.message : "发送失败，请核查邮件后重试"); }
    finally { setContactBusy(false); }
  }
  function open(order: AdminOrder) { setSelected(order); setChecked(false); setReference(""); setDelivery({ email: "", password: "", codeUrl: "" }); setActionError(""); }
  function openMail(order: AdminOrder) {
    setMailNote("");
    setGuideLoading(order.supplierPlan==="vietnamPlus30" && order.status!=="complete");
    setLedger(null);setExtraCost("");setLedgerBusy(order.supplierPlan==="vietnamPlus30" && order.status!=="complete");
    setQuickGuide(null); setUseGuide(null); setGuideError(false);
    setDraggingFiles(false);setMailOrder(order); setConfirmFollowup(false); setCard(""); setIncludeTutorial(order.supplierPlan !== "muse310"); setMailError(""); setMailFiles([]); setSelectedFileIds([]);
    setMailSources([]); setMailGoodsNo(""); setMailInstructions("");
    setLoadingMailFiles(true);
  }
  const [reviewingMail,setReviewingMail] = useState("");
  async function reviewDelivery(order: AdminOrder, recipient?: string) {
    if (reviewingMail || !order.manualAttempt) return;
    if (recipient && !window.confirm(`订单 ${order.code} · ${order.title}\n收件邮箱 ${recipient}\n\n已核实这笔订单未发出，确认恢复手动发货？此操作不会发送邮件或采购。`)) return;
    setReviewingMail(order.id);
    try {
      if (recipient) {
        await api("prepare-mail-retry",{id:order.id,attempt:order.manualAttempt,recipient,confirmNotSent:true});
        openMail({...order,manualMailStatus:"retry",...(order.product==="muse-token" ? {contactEmail:recipient} : {target:recipient})});
      } else {
        const result=await api("reconcile-delivery",{id:order.id});
        setAlert(result.reconciled ? `订单 ${order.code} 已核实发货。` : `订单 ${order.code} 尚未匹配到发货邮件，请核对发件箱。`);
      }
    } catch (cause) { setAlert(cause instanceof Error ? cause.message : "操作失败，请刷新订单"); }
    finally { setReviewingMail(""); void load(); }
  }
  async function confirmExternal(event: FormEvent) {
    event.preventDefault(); if (!externalOrder || externalBusy || !externalChecked) return;
    setExternalBusy(true); setExternalError("");
    try {
      await api("confirm-external-delivery", { id: externalOrder.id, checked: externalChecked, note: externalNote });
      setAlert(`订单 ${externalOrder.code} 已确认完成交付；没有重复采购或发送邮件。`);
      const finished = externalOrder; setContactFeedback(null); setExternalOrder(null); await load(); openCost(finished);
    } catch (cause) { setExternalError(cause instanceof Error ? cause.message : "确认结果不明，请刷新订单核查"); }
    finally { setExternalBusy(false); }
  }
  const changingMail = mailBusy || uploadingFile || removingFile || ledgerBusy;
  const mailPending = changingMail || loadingMailFiles || guideLoading;
  async function changeReservation(action:"reserve"|"release"){
    if(!mailOrder || mailPending) return;
    if(action==="release" && !window.confirm("确认本单没有使用这些库存？释放后可分给其他订单。")) return;
    setLedgerBusy(true); setMailError("");
    try {
      setLedger(await api("plus-stock",{id:mailOrder.id,action}));
      setExtraCost("");
    } catch(e) {setMailError(e instanceof Error?e.message:"修改预留失败");}
    finally {setLedgerBusy(false);}
  }
  function addMailFiles(fileList: FileList | null) {
    if (!mailOrder || !fileList?.length || mailBusy || removingFile) return;
    const files=Array.from(fileList);
    const pending=uploads.current;
    const invalid=files.find(file=>!file.size || file.size>15_000_000 || !/^(image\/(png|jpeg|webp|gif)|video\/(mp4|quicktime|webm))$/.test(file.type));
    if(invalid){setMailError(invalid.name+" 请选择非空、15 MB 以内的图片或短视频");return;}
    if(mailFiles.length+pending.length+files.length>4 ||
      [...mailFiles,...pending.map(p=>p.file),...files].reduce((n,f)=>n+f.size,0)>20_000_000){
      setMailError("每单最多 4 个附件，合计不超过 20 MB。请减少文件后重试。");return;
    }
    setMailError("");
    const batch=files.map(file=>({file,url:URL.createObjectURL(file),progress:0}));
    pending.push(...batch);
    setUploadRows([...pending]);
    const orderId=mailOrder.id;
    async function upload(item:typeof batch[number]):Promise<DeliveryFile>{
      const {file}=item;
      const metadata=encodeURIComponent(JSON.stringify({orderId,name:file.name,mime:file.type,size:file.size}));
      const post=async(path:string,chunk:Blob,extra:Record<string,string>={})=>{
        const response=await fetch(storeApiUrl("/api/admin/delivery-file/"+path),{
          method:"POST",headers:{"Content-Type":"application/octet-stream",...extra},body:chunk,
          credentials:"include",cache:"no-store",signal:AbortSignal.timeout(60000)
        });
        const data=await response.json().catch(()=>null);
        if(!response.ok||!data)throw new Error(data?.message||"附件上传失败");
        return data;
      };
      const first=file.slice(0,1_000_000);
      const started=await post("start",first,{"X-Delivery-File":metadata});
      const progress=(bytes:number)=>{
        item.progress=Math.round(bytes*100/file.size);
        setUploadRows([...pending]);
      };
      try {
        progress(first.size);
        for(let offset=first.size,part=1;offset<file.size;offset+=started.chunkBytes,part++){
          const chunk=file.slice(offset,offset+started.chunkBytes);
          await post(started.id+"/"+part,chunk);
          progress(offset+chunk.size);
        }
      } catch(cause){void api("delivery-file/remove",{id:started.id}).catch(()=>{});throw cause;}
      return {id:started.id,name:file.name,mime:file.type,size:file.size,uploadedBytes:file.size};
    }
    void Promise.allSettled(batch.map(upload)).then(results=>{
      const done:DeliveryFile[]=[],errors:string[]=[];
      results.forEach((result,i)=>{
        const item=batch[i];
        pending.splice(pending.indexOf(item),1);
        URL.revokeObjectURL(item.url);
        if(result.status==="fulfilled")done.push(result.value);
        else errors.push(item.file.name+"："+(result.reason?.message||"上传失败"));
      });
      setUploadRows([...pending]);
      setMailFiles(current=>[...current,...done.filter(f=>!current.some(x=>x.id===f.id))]);
      setSelectedFileIds(current=>Array.from(new Set([...current,...done.map(f=>f.id)])));
      if(errors.length)setMailError(errors.join("；"));
    });
  }
  async function removeMailFile(id: string) {
    if (mailPending) return;
    setRemovingFile(true);
    try { await api("delivery-file/remove", { id }); setMailFiles(current => current.filter(file => file.id !== id)); setSelectedFileIds(current => current.filter(fileId => fileId !== id)); }
    catch (cause) { setMailError(cause instanceof Error ? cause.message : "删除附件失败"); }
    finally { setRemovingFile(false); }
  }
  const mailRecipient = mailOrder?.product === "muse-token" ? mailOrder.contactEmail || "" : mailOrder?.target || "";
  async function sendDelivery(event: FormEvent) {
    event.preventDefault(); if (!mailOrder || mailPending || uploads.current.length) return;
    if (mailOrder.status === "complete" && !confirmFollowup) { setMailError("请先勾选确认补发"); return; }
    if(stockIds && extraCents===null){setMailError("请填写代充总成本，最多两位小数");return;}
    setMailBusy(true); setMailError("");
    try {
      const response = await api("send-delivery", { id: mailOrder.id, card, ...(mailOrder.manualMailStatus==="retry" ? {retryAttempt:mailOrder.manualAttempt,recipient:mailRecipient} : {}), ...(stockIds?{stockIds,extraCost:extraCents}:{}), templateVersion: useGuide && !mailGoodsNo ? quickGuide?.updatedAt : undefined, includeTutorial, fileIds: selectedFileIds, freeText: !mailGoodsNo && mailOrder.status !== "complete" && mailOrder.product !== "muse", goodsNo: mailGoodsNo, instructions: mailInstructions, confirmResend:mailOrder.status === "complete" && confirmFollowup });
      if (!response?.ok) throw new Error("邮件发送失败");
      setMailSuccess({ code: mailOrder.code, to: mailRecipient });
      setAlert(`订单 ${mailOrder.code} 的邮件已发送到 ${mailRecipient}${mailOrder.status === "complete" ? "，可继续售后" : "，订单已交付"}`);
      const finished=mailOrder, goods=mailGoodsNo; setCard(""); setMailOrder(null); mailDialog.current?.close(); await load(); if(finished.status !== "complete" && !stockIds) openCost(finished,goods);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "邮件发送失败，请核查发件箱";
      if (cause instanceof ApiError && cause.status===502 && mailOrder.status==="processing") {
        setMailOrder(null); mailDialog.current?.close(); setAlert(message); void load();
      } else setMailError(message);
    }
    finally { setMailBusy(false); }
  }
  const [cancelling, setCancelling] = useState<string | null>(null);
  async function cancelOrder(order: AdminOrder) {
    const undo = order.status === "processing";
    const method = order.method === "wechat" ? "微信" : "支付宝";
    const message = undo
      ? `订单 ${order.code} · ${order.title} · ${method} ¥${formatMoney(order.amountCents)}\n\n请核对${method}账单，确认没有收到这笔钱，也没有采购、发货或充值。\n撤销后将扣回统计收入并释放预留库存，不会发起退款。\n\n确认撤销核款并取消订单？`
      : order.status === "reported"
        ? `订单 ${order.code} 的客户已反馈付款，请先核对微信或支付宝收款记录。确认未到账并取消该订单？`
        : `取消订单 ${order.code}？请确认客户尚未付款。`;
    if (cancelling || !window.confirm(message)) return;
    setCancelling(order.id);
    try {
      await api("update", undo
        ? { id: order.id, action: "cancel_confirmation", checked: true, paidAt: order.paidAt }
        : { id: order.id, action: "cancel" });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "取消失败，请刷新后重试");
    } finally {
      setCancelling(null);
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault(); if (!selected || busy) return; setBusy(true); setActionError("");
    try { const result = await api("update", { id: selected.id, action: selected.status === "processing" ? "complete" : "confirm", checked: selected.status === "processing" ? checked : true, reference, delivery, confirmAutoCard: selected.title === token30Title && checked }, selected.title === token30Title ? 90000 : undefined); if (result.message) setAlert(result.message); const finished=selected; setSelected(null); await load(); if(finished.status === "processing" && finished.product !== "muse-token" && finished.costCents == null) openCost(finished); }
    catch (e) { setActionError(e instanceof Error ? e.message : "操作失败"); }
    finally { setBusy(false); }
  }
  async function exportCsv() {
    try {
      if ((await api("login-mode")).factors && !(await api("factors",{action:"export"})).ok) {
        setError("请重新登录后在 5 分钟内导出订单。"); return;
      }
    } catch {setError("无法验证登录状态，请重新登录后导出。");return}
    const cell = (value: unknown) => { const text = String(value ?? ""); return `"${(/^[=+@\-\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`; };
    const rows = [["订单码", "订单号", "商品", "金额", "邮箱/邀请码", "支付方式", "状态", "下单时间", "支付交易单号"], ...(result?.orders || []).map(o => [o.code, o.id, o.title, formatMoney(o.amountCents), o.target, o.method === "wechat" ? "微信" : "支付宝", labels[o.status], date(o.createdAt), o.reference])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `订单-第${page + 1}页.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (auth !== "ready" || !result) return (
    <main className="workbench wb-auth owner-desk">
      <form className="wb-login" onSubmit={login}>
        <div className="wb-brand-icon"><LockKeyhole size={24}/></div>
        <p className="wb-eyebrow">{storeName}</p>
        <h1>店主工作台</h1>
        <p>登录后可核实收款、处理发货和管理商品。</p>
        {auth === "loading" ? (error ? <button type="button" className="wb-primary" disabled={syncing} onClick={() => void load()}>{syncing ? "正在重连…" : "重新连接"}</button> : <p>正在连接工作台…</p>) : <>
          {sms === null ? <p>正在读取登录方式…</p> : sms ? <>
            {factors && <button type="button" disabled={busy} className="wb-action" onClick={async ()=>{
            setBusy(true);
            try { await passkeyLogin(api); setFactor(""); setCode(""); setPhone(""); setAuth("loading"); }
            catch { setError("通行密钥未验证，请重试或使用短信登录"); }
            finally { setBusy(false); }
          }}>使用通行密钥登录</button>}
          <label htmlFor="admin-phone">管理员手机号</label>
            <input id="admin-phone" type="tel" autoComplete="tel" required maxLength={24} value={phone} onChange={e => setPhone(e.target.value)}/>
            <label htmlFor="admin-code">短信验证码</label>
            <input id="admin-code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={e => setCode(e.target.value)}/>
            <button type="button" className="wb-action" disabled={busy || sending || !!cooldown || !phone} onClick={sendCode}>
              {sending ? "发送中…" : cooldown ? cooldown + " 秒后重新获取" : "获取验证码"}
            </button>
          {factors && <><label htmlFor="admin-factor">动态码或恢复码（已绑定时必填）</label>
          <input id="admin-factor" type="password" autoComplete="off" maxLength={32} placeholder="未绑定请留空" value={factor} onChange={e=>setFactor(e.target.value.trim())}/></>}
          </> : <>
          <label htmlFor="admin-password">管理密码</label>
          <div className="desk-password">
          <input id="admin-password" type={showPassword?"text":"password"} autoComplete="current-password" required
            value={password} onChange={e => setPassword(e.target.value)} />
          <button type="button" aria-label={showPassword?"隐藏密码":"显示密码"} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button>
          </div>
          </>}
          <button type="submit" className="wb-primary" disabled={busy || sending || sms === null}>{busy ? "登录中…" : "登录工作台"}</button>
        </>}
        {error && <p role="alert" className="wb-error">{error}</p>}
        <Link href="/">返回商店 <ArrowUpRight size={14}/></Link>
      </form>
    </main>
  );
  function changePage(next:number){
    setPage(next);
    document.querySelector(".wb-order-section")?.scrollIntoView({block:"start",behavior:"instant"});
  }
  const filtered = Boolean(status || search || telegramRef);
  return <main className="workbench owner-desk">
    {mailSuccess && <div className="wb-mail-success" role="status"><span className="wb-success-check" aria-hidden="true">✓</span><div><strong>邮件发送成功</strong><p>订单 {mailSuccess.code} · {mailSuccess.to}</p></div><button type="button" aria-label="关闭发送成功提示" onClick={() => setMailSuccess(null)}><X size={20}/></button></div>}
    <WorkspaceTools/>
    <OwnerHeader section={section} onSelect={showSection} pendingReviews={pendingPayouts+(applications??0)}
      sound={soundEnabled} onSound={enableSound} onLogout={logout} offline={Boolean(error)} />
    {securityNotice && <p className="wb-error" role="alert">{securityNotice}</p>}
    {alert && <div className="wb-alert" role="status"><span>{alert}</span><button aria-label="关闭提醒" onClick={() => setAlert("")}>×</button></div>}
    {error && <p className="wb-error" role="alert">{error} <button type="button" className="desk-reset" disabled={syncing} onClick={()=>void load()}>重新同步</button></p>}
    <WorkspaceView active={section === "agent-list"}>
      <div className="owner-agents">
        <nav className="wb-workspace-nav" aria-label="代理管理">
          <a {...link("agent-list")}>代理列表</a>
          {applications!==null && <a {...link("partner-applications")}>合伙人申请{applications>0 && <span className="wb-payout-badge">{applications}</span>}</a>}
          <a {...link("agent-rules")}>商品佣金</a>
          <a {...link("commission-review")}>风险管理</a>
          <a {...link("payout-review")}>提现审核{pendingPayouts > 0 && <span className="wb-payout-badge">{pendingPayouts}</span>}</a>
        </nav>
        {view==="partner-applications" ? <PartnerApplications api={api} refreshCounts={refreshCounts}/> : <AgentManagement api={api} view={view}/>}
      </div>
    </WorkspaceView>
    <div hidden={section !== "orders"}>
      <OrderOverview summary={{...result.summary,todayCents:result.business?.todayCents ?? null}} todayProfit={result.dailyProfit?.[0]} filter={search || telegramRef ? "" : status} select={filterOrders} openStats={() => showSection("stats")} />
      <section className="wb-order-section" aria-busy={refreshing && !error}>
        <div className="wb-toolbar">
          <h2>订单列表 <span>{refreshing ? "…" : result.count.total}</span></h2>
          {updated && <small className="desk-updated">{error?"上次同步":"已同步"} {updated}</small>}
          <div>
            <button type="button" className="owner-attention" aria-pressed={status === "attention"}
              onClick={() => filterOrders(status === "attention" ? "" : "attention")}>
              <TriangleAlert size={15} />异常待处理
            </button>
            <button type="button" disabled={syncing} data-syncing={syncing} onClick={() => void load()} aria-label="刷新" title="刷新">
              <RefreshCw size={15} /><span>刷新</span>
            </button>
            <button type="button" onClick={exportCsv} disabled={refreshing || !result.orders.length}
              aria-label="导出当前页" title="导出当前页">
              <Download size={15} /><span>导出当前页</span>
            </button>
          </div>
        </div>
        <form className="wb-filters" onSubmit={event => {
          event.preventDefault();
          setTelegramRef("");
          setPage(0);
          setSearch(query.trim());
        }}>
          <div>
            <Search size={17} />
            <input aria-label="搜索订单" placeholder="订单码 / 单号 / 邮箱 / 邀请码" value={query}
              onChange={event => setQuery(event.target.value)} maxLength={128} />
            {query && <button type="button" aria-label="清空搜索" onClick={() => {
              setQuery("");
              setSearch("");
              setPage(0);
            }}><X size={16} /></button>}
          </div>
          <select aria-label="订单状态" value={status} onChange={event => {
            setTelegramRef("");
            setStatus(event.target.value);
            setPage(0);
          }}>
            <option value="">全部状态</option>
            {Object.entries(labels).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
            <option value="christmas">圣诞礼物已核款 · GPT {result.summary.gifts ?? 0} / 10{result.summary.partnerGifts ? " · 原合伙人订单 " + result.summary.partnerGifts : ""}</option>
            <option value="delivery">待发货（排除异常）</option>
            <option value="attention">异常待处理</option>
            {status.startsWith("review:") && <option value={status}>待核实利润（{status.slice(7)}）</option>}
          </select>
          <button type="submit" className="wb-primary">查询</button>
        </form>
        {filtered && <div className={status === "attention" ? "owner-hint is-warning" : "owner-hint"}>
          <span>{telegramRef ? "已定位到通知中的订单" : status === "attention"
            ? "请先核查采购记录、发件箱和库存，避免重复采购或发货。"
            : status === "reported" ? "请逐笔对照收款账单，核对金额、订单码和付款时间。"
            : status === "processing" ? "收款已核实。请检查货源与收件信息，再逐笔确认交付。"
            : "已筛选订单"}</span>
          <button type="button" onClick={() => filterOrders("")}>查看全部订单</button>
        </div>}
        {refreshing ? <div className="wb-empty">{error ? "暂时无法加载订单" : "正在查询订单…"}</div>
          : !result.orders.length ? <div className="wb-empty">
            <ClipboardList size={30} />
            <h3>{status === "attention" && !search ? "暂无待处理异常" : filtered ? "暂无匹配订单" : "暂无订单"}</h3>
            <p>{filtered ? "可调整筛选条件，或查看全部订单。" : "客户下单后，订单会自动出现在这里。"}</p>
          </div> : <div className="wb-table-scroll">
            <table aria-label="订单明细">
              <thead><tr>
                <th scope="col">订单 / 商品</th><th scope="col">买家信息</th>
                <th scope="col">金额 / 方式</th><th scope="col">状态</th>
                <th scope="col">下单时间</th><th scope="col">操作</th>
              </tr></thead>
              <tbody>{result.orders.map(order => {
                const manualReview = order.status==="processing" && order.manualMailStatus==="unknown" && !order.supplierState;
                const retryReady = order.status==="processing" && order.manualMailStatus==="retry" && !!order.manualAttempt && !order.supplierState;
                const recipient = order.product==="muse-token" ? order.contactEmail || "" : order.target;
                const invalidAddress = !validDeliveryAddress(recipient);
                const outcomeUnknown = order.status === "processing" &&
                  (manualReview || order.supplierState === "purchase_unknown" || order.supplierState === "mail_unknown");
                const canStartDelivery = order.product !== "partner" && order.status === "processing" && !order.supplierState && !order.emailSentAt && !order.manualMailStatus;
                const canResumeDelivery = order.status === "processing" && !order.emailSentAt &&
                  (order.supplierState === "awaiting" || order.supplierState === "ready");
                const customItem = order.supplierPlan?.startsWith("custom:");
                const autoCard = order.product === "muse-token" && order.title === token30Title;
                const supplierToken = order.product === "muse-token" && order.title === "Muse Token · 300亿 Token";
                const supplierItem = (order.product === "muse" && order.supplierPlan !== "muse310") || supplierToken || (order.product === "gpt" && !customItem);
                const fromGeminiStock = order.supplierPlan === "geminiPro3m";
                const fromLeadxus = (order.supplierPlan!=="museWarranty" && order.supplierProvider === "leadxus") || (supplierToken && canStartDelivery);
                const canBuyDirect = order.upstreamEnabled!==false && order.supplierPlan !== "museWarranty" && order.supplierPlan !== "museOld" && order.supplierPlan !== "muse310" && supplierItem && (supplierToken || !fromLeadxus) && !fromGeminiStock && (order.product !== "gpt" || (!!order.supplierPlan && order.supplierPlan !== "mailCom"));
                const attention = outcomeUnknown || (order.status === "processing" && status === "attention");
                return <tr key={order.id} className={attention ? "needs-review" : undefined}>
                  <td className="owner-item">
                    <strong className="wb-code">{order.code}</strong>
                    {order.selfReason && <span className="wb-agent-badge">自购不分佣 · {order.selfPromoter} · {order.selfReason==="email"?"本人邮箱":"本人登录"}</span>}
                    {order.agentId && <span className="wb-agent-badge">代理订单 · {order.agentName || "代理待核实"}</span>}
                    <span>{order.title}{order.christmasGift === 1 && " · 圣诞账号特价（核对付款备注订单码）"}{order.partnerGift === 1 && " · 圣诞合伙人礼物"}</span>
                    {order.sourceNote && <details className="order-supply-note">
                      <summary>查看货源</summary><SourceNote note={order.sourceNote}/>
                    </details>}
                    <small title={order.id} className="wb-order-id">{order.id}</small>
                    <button type="button" className="wb-copy-all" onClick={() => copyOrder(order)}>
                      <Copy size={13} />复制本单全部信息
                    </button>
                    {copyFeedback?.orderId === order.id && <small className="wb-copy-feedback" role="status">{copyFeedback.message}</small>}
                  </td>
                  <td className="owner-contact">
                    <small>{needsInvite(order) ? "账号邀请码" : "收件邮箱"}</small>
                    <button type="button" className="wb-copy-value" title="点击复制"
                      onClick={() => void copyOrderText(order, order.target, needsInvite(order) ? "邀请码" : "收件邮箱")}>
                      <span>{order.target}</span><Copy size={13}/>
                    </button>
                    {needsInvite(order) && order.contactEmail && <>
                      <small>联系邮箱</small>
                      <button type="button" className="wb-copy-value" title="点击复制联系邮箱"
                        onClick={() => void copyOrderText(order, order.contactEmail!, "联系邮箱")}>
                        <span>{order.contactEmail}</span><Copy size={13}/>
                      </button>
                    </>}
                  </td>
                  <td className="owner-amount">
                    <strong>¥{formatMoney(order.amountCents)}</strong>
                    {(order.quantity ?? 1) > 1 && <span>{order.quantity} 份</span>}
                    <span>{order.method === "wechat" ? "微信" : "支付宝"}</span>
                  </td>
                  <td className="owner-stage">
                    <span className={`wb-status is-${order.status}`}>{labels[order.status]}</span>
                    {attention && <small className="owner-risk"><TriangleAlert size={13} />需核查</small>}
                    {order.reference && <small title={order.reference}>交易号：{order.reference}</small>}
                  </td>
                  <td className="owner-date"><span>{date(order.createdAt)}</span></td>
                  <td className="owner-operations">
                    {contactFeedback?.orderId === order.id && order.status!=="complete" && <div className="wb-supplier-feedback success" role="status">{contactFeedback.message}<button type="button" className="wb-action" onClick={()=>setHistoryOrder(order)}>查看本次邮件</button></div>}{supplierFeedback?.orderId === order.id && !(supplierFeedback.kind === "error" && (order.status === "complete" || order.supplierState === "sent")) && <div className={`wb-supplier-feedback ${supplierFeedback.kind}`} role="alert">{supplierFeedback.message}</div>}{supplierBusy === order.id && <div className="wb-supplier-feedback" role="status">正在向货源查询并处理发货，请稍候…</div>}{(order.product === "gpt" || order.product === "muse" || (order.product === "muse-token" && order.title === "Muse Token · 300亿 Token")) && order.supplierState && <small>货源状态：{({ awaiting: order.supplierPlan === "muse310" && order.supplierTradeNo ? "已有采购单，待核对卡密和兑换网址" : "等待货源发货，可再次查询", purchasing: "采购处理中，请核查", purchase_unknown: "采购结果待核查", sending: "邮件发送中，请核查", mail_unknown: "邮件结果待核查", ready: "已获取卡密", sent: "已发货" } as Record<string, string>)[order.supplierState] || order.supplierState}</small>}
          {order.supplierTradeNo && <div className="wb-procurement-order">
            <small>采购订单号</small>
            <button type="button" className="wb-copy-value" title="复制采购订单号"
              onClick={() => void copyOrderText(order, order.supplierTradeNo!, "采购订单号")}>
              <span>{order.supplierTradeNo}</span><Copy size={13} aria-hidden="true"/>
            </button>
          </div>}
          {!!order.emailSentAt && <div className="wb-mail-sent"><strong>✓ 邮件已发送{(order.emailSendCount || 0) > 1 ? ` · ${order.emailSendCount} 次` : ""}</strong><small>最近发送：{date(order.emailSentAt)}</small></div>}
                    {outcomeUnknown && <div className="owner-review-note">
                      {manualReview && invalidAddress ? "邮箱格式错误，请核对收件人。" : order.supplierState === "purchase_unknown" ? "请核查采购记录，勿重复采购。" : "发货邮件待核查，请先查看已发送邮件。"}
                      {manualReview && order.manualAttempt && <form key={order.manualAttempt} className="wb-order-actions" onSubmit={event=>{
                        event.preventDefault();
                        const address=invalidAddress ? String(new FormData(event.currentTarget).get("recipient") || "").trim() : recipient;
                        if (!validDeliveryAddress(address)) { setAlert("请检查邮箱格式"); return; }
                        void reviewDelivery(order,address);
                      }}>
                        {invalidAddress ? <input aria-label="核对收件邮箱" type="email" required maxLength={254} name="recipient" defaultValue={recipient.replace(/@\.+/,"@")}/>
                          : <button type="button" className="wb-action" disabled={!!reviewingMail} onClick={()=>void reviewDelivery(order)}>核查发件箱</button>}
                        <button className="wb-action wb-send" type="submit" disabled={!!reviewingMail}>
                          {reviewingMail===order.id ? "处理中…" : invalidAddress ? "修正邮箱并恢复手动发货" : "确认未发出，恢复手动发货"}
                        </button>
                      </form>}
                    </div>}
                    {order.manualMailStatus==="sending" && <small role="status">发货邮件发送中…</small>}
                    {fromLeadxus && <small>采购渠道：Leadxus{supplierToken ? " · 30 次 CDK" : ""}</small>}
                    <div className="wb-order-actions">
                      {order.product === "partner" && <small>{order.status==="complete" ? "合伙人已永久开通" : order.status==="processing" ? "已核款，待开通，请核查邮箱" : "由支付宝自动核款"}</small>}
                      {order.product !== "partner" && !["processing", "complete", "cancelled"].includes(order.status) && <button className="wb-action wb-verify" onClick={() => open(order)}><ShieldCheck size={14}/>核实收款</button>}
                      {(customItem || (order.product==="muse-token" && !supplierToken && order.contactEmail)) && (canStartDelivery || canResumeDelivery) &&
                        <button type="button" className="wb-action wb-send" disabled={!!supplierBusy} onClick={()=>void supplierDeliver(order,false,true)}>使用库存发货</button>}
                      {supplierItem && (canStartDelivery || canResumeDelivery) && <button
                        type="button" className="wb-action wb-send" disabled={!!supplierBusy}
                        onClick={() => void supplierDeliver(order)}>
                        {supplierBusy === order.id ? "正在发货…" : canResumeDelivery ? "继续查询与发货" :
                          order.upstreamEnabled===false ? "使用库存发货" : order.supplierPlan === "museWarranty" ? "优先库存并发货" : order.supplierPlan === "museOld" ? "发老号库存" : supplierToken ? "优先库存并发货" : fromLeadxus ? "询价并发货" : order.product === "muse" ? "优先库存并发货" : (order.supplierPlan === "mailCom" || fromGeminiStock) ? "使用库存发货" : "采购并发邮件"}
                      </button>}
                      {canStartDelivery && canBuyDirect && <button type="button" className="wb-action wb-send"
                        disabled={!!supplierBusy} onClick={() => void supplierDeliver(order, true)}>{supplierToken ? "采购 30 次 CDK 并发货" : "一键采购并发货"}</button>}
                      {!autoCard && (canStartDelivery || retryReady) && (order.product !== "muse-token" || order.contactEmail) &&
                        <button type="button" className="wb-action wb-send" disabled={!!supplierBusy} onClick={() => openMail(order)}>
                          <Mail size={14}/>{retryReady ? "重新手动发货" : "手动发货"}
                        </button>}
                      {canStartDelivery && (order.product!=="muse-token" || (supplierToken && order.contactEmail)) &&
                        <button type="button" className="wb-action" disabled={!!supplierBusy} onClick={() => {
                          setExternalNote(""); setExternalChecked(false); setExternalError(""); setExternalOrder(order);
                        }}>确认已交付</button>}
                      {order.product === "muse" && order.status === "complete" && <button
                        type="button" className="wb-action wb-resend"
                        disabled={!!supplierBusy} title="向买家邮箱发送卡密" onClick={() => openMail(order)}>
                        <Mail size={14}/>再次发送
                      </button>}
                      {needsInvite(order) && !supplierToken && canStartDelivery &&
                        <button type="button" className="wb-action wb-send" onClick={() => open(order)}>完成充值</button>}
                      {(order.product !== "muse-token" || order.contactEmail) && <button className="wb-action" onClick={() => { setContactMessage(""); setContactError(""); setContactOrder(order); }}><Mail size={14}/>联系客户</button>}
                      {!!order.canCancelConfirmation && <button type="button" className="wb-action owner-cancel"
                        disabled={!!cancelling || !!supplierBusy} aria-label={`撤销核款并取消订单 ${order.code}`}
                        onClick={() => void cancelOrder(order)}>{cancelling === order.id ? "取消中…" : "取消订单"}</button>}
                      {!!order.contactedAt && <span className="wb-done">已联系</span>}{order.status === "complete" && <span className="wb-done">已交付 · 可售后</span>}
                    </div>
                    <div className="owner-detail-bar">
                      <details className="wb-cost"><summary>{order.costCents == null ? "成本待核实" : order.costSource === "fixed" ? "手动成本 · " : order.costSource === "provisional" ? "暂定成本 · " : ""}{order.costCents != null && `毛利 ¥${formatMoney(order.amountCents-order.costCents)} · 分佣后 ${order.agentId && order.commissionCents != null && order.commissionControlState !== "hold" && order.commissionControlState !== "refunded" ? `¥${formatMoney(order.amountCents-order.costCents-order.commissionCents)}` : "待核实"}`}</summary><div className="wb-cost-details"><span>货源：{order.costSupplierName || "未填写"}</span><span>商品编号：{order.costGoodsNo || "未填写"}</span><span>{order.costSource==="provisional"?"暂定总成本":"采购总成本"}：{order.costCents == null ? "待核实" : `¥${formatMoney(order.costCents)}`}</span>{order.agentId && <span>代理佣金：{!order.commissionRuleVersion || order.commissionCents == null || order.commissionCents > order.amountCents ? "待核实" : `¥${formatMoney(order.commissionCents)}`}{order.commissionControlState === "refunded" ? "（已冲正）" : order.commissionControlState === "hold" ? "（已冻结）" : ""}</span>}<small>毛利 = 订单金额 − 采购成本。分佣后利润再扣代理佣金，未扣支付手续费和固定开支。</small>{["processing","complete"].includes(order.status) && <button className="wb-action" onClick={() => openCost(order)}>{order.costCents == null ? "补录成本" : "修改成本"}</button>}</div></details>
                      <details className="owner-actions">
                        <summary>更多操作<ChevronDown size={14}/></summary>
                        <div className="wb-order-actions">
                          {order.product !== "partner" && (order.product !== "muse-token" || supplierToken || order.contactEmail) && <button className="wb-action" onClick={() => setHistoryOrder(order)}>查看发货内容</button>}
                          {(order.product !== "muse-token" || order.contactEmail) && <button className="wb-action" onClick={() => setTimelineOrder(order)}>客户邮件与订单</button>}
                          <OrderTraffic id={order.id}/>
                          {["pending","expired","reported"].includes(order.status) &&
                            <button type="button" className="wb-action owner-cancel" disabled={!!cancelling} aria-label={`取消订单 ${order.code}`}
                              onClick={() => void cancelOrder(order)}>取消订单</button>}
                        </div>
                      </details>
                    </div>
                  </td>
                </tr>;
              })}</tbody>
            </table>
          </div>}
        <footer className="wb-pagination">
          <span>共 {refreshing ? "…" : result.count.total} 笔 · 每页 50 笔</span>
          <div>
            <button disabled={page === 0 || refreshing} onClick={() => changePage(page - 1)}>上一页</button>
            <span>{page + 1}</span>
            <button disabled={refreshing || (page + 1) * 50 >= result.count.total} onClick={() => changePage(page + 1)}>下一页</button>
          </div>
        </footer>
      </section>
    </div>
    <div hidden={section !== "goods"}>
    <WorkspaceView active={section==="goods"}>
      <PlusStockPanel/>
      {stockFailed && <p className="wb-error" role="alert">商品同步失败。{catalog.length?"当前显示上次库存，请刷新后再操作。":"请点击刷新采购价重试。"}</p>}
      <GoodsPanel products={catalog} onSaleChanged={(key,saleState)=>setCatalog(rows=>rows.map(row=>row.key===key?{...row,saleState}:row))} inactive={inactive} other={otherBatches} prices={stockResults} busy={stockBusy}
        checked={stockCheckedAt} refresh={refreshStock} inspect={setChoiceKey}/>
    </WorkspaceView>
    </div>
    <div hidden={section !== "stats"}>
      <p className="wb-agent-help">经营数据已排除指定邮箱和测试邮箱的订单，订单管理仍保留全部记录。</p>
      {result.business ? <section className="owner-figures" aria-label="经营数据">
        <div><span>累计确认收款</span><strong>¥{formatMoney(result.business.revenueCents)}</strong></div>
        <div><span>今日确认收款（北京时间）</span><strong>¥{formatMoney(result.business.todayCents)}</strong></div>
        <div><span>累计订单</span><strong>{result.business.total}</strong></div>
        <div><span>已完成</span><strong>{result.business.completed}</strong></div>
      </section> : <p role="status">经营数据暂时无法获取，请稍后刷新。</p>}
      {result.dailyProfit && <DailyProfit rows={result.dailyProfit} onReview={day => { filterOrders(`review:${day}`); showSection("orders"); }} />}
      <WorkspaceView active={section==="stats"}><TrafficPanel /></WorkspaceView>
    <section className="wb-visitors"><div className="wb-visitor-heading"><div><h2>访客数据</h2>{visitsFailed && <p role="alert">访客数据未能更新，将自动重试。</p>}<p>这里按访问次数统计，最近 50 次按时间排列。同一浏览器重复来访可能计多次，去重人数见上方「独立访客 UV」。没有渠道标记或来源记录时，无法区分直接打开和应用隐藏来源。</p></div><div className="wb-visitor-stats"><span>今日 <b>{visits?.summary.today ?? "—"}</b></span><span>近 7 天 <b>{visits?.summary.last7Days ?? "—"}</b></span><span>累计 <b>{visits?.summary.total ?? "—"}</b></span></div></div><div className="wb-visit-list"><div className="wb-visit-row wb-visit-head"><span>访问时间</span><span>页面</span><span>来源</span><span>设备</span></div>{visits?.recent.map((visit,i) => <div className="wb-visit-row" key={visit.createdAt+"-"+i}><span>{date(visit.createdAt)}</span><span>{visit.page === "/" ? "商店首页" : visit.page}</span><span>{(visit.channel!=="unknown" && visit.platform && platformLabel(visit.platform)) ||
        (visit.referral ? "代理链接" : visit.reportedSource ? "自报 · "+reportedSources.find(([key])=>key===visit.reportedSource)?.[1] : visitSourceLabels[visit.source]) || "其他网站"}
        {visit.evidence && visit.evidence!=="unknown" && <small> · {trafficEvidence[visit.evidence]}</small>}
        {visit.campaign && <small> · {visit.campaign}</small>}</span><span>{visitDeviceLabels[visit.device] || "电脑"}</span></div>)}{visits && visits.recent.length === 0 && <p className="wb-visit-empty">还没有访客记录；访客打开商店后会自动统计。</p>}</div></section>
    </div>
    <div hidden={section !== "settings"}>
      <nav className="desk-settings-nav" aria-label="设置分类">
        {[["announcement","商店公告"],["skin","全站皮肤"],["alerts","订单提醒"],["security","安全中心"],["tutorial","发货教程"],["bridge","邮件核对"]].map(([id,label])=>
          <button key={id} type="button" aria-pressed={settingsTab===id} onClick={()=>setSettingsTab(id)}>{label}</button>)}
      </nav>
      {section === "settings" && settingsTab === "security" && <AdminSecurity api={api}/>}
      {section === "settings" && settingsTab === "skin" && <SkinEditor save={setting => api("skin", setting)} />}
      {((settingsTab==="announcement" && announcementFailed) || (settingsTab==="tutorial" && tutorialFailed)) &&
        <p className="wb-error" role="alert">读取失败，已保留原设置。 <button type="button" className="desk-reset" onClick={()=>setSettingsRetry(v=>v+1)}>重新读取</button></p>}
      <WorkspaceView active={section==="settings" && settingsTab==="announcement"}>
        {announcement ? <AnnouncementEditor announcement={announcement} onSaved={setAnnouncement} /> : !announcementFailed && <p role="status">正在读取公告…</p>}
      </WorkspaceView>
      <section hidden={settingsTab!=="alerts"} className="wb-visitors">
        <h2>订单提醒</h2>
        <p>本机开启手机推送后，会收到新订单和买家付款反馈，到账仍需核实。iPhone 请在 Safari 中将工作台添加到主屏幕，再从主屏幕打开并开启推送。</p>
        <div className="wb-order-actions">
          <button className="wb-action" onClick={enablePhonePush} disabled={pushBusy}>
            <Bell size={15}/>{pushBusy ? "连接中…" : pushEndpoint ? "测试手机推送" : "开启手机推送"}
          </button>
          <button className="wb-action" onClick={enableDesktopAlerts}>
            <Monitor size={15}/>{desktopAlerts ? "桌面提醒已开" : "开启桌面提醒"}
          </button>
        </div>
        <h3>本机安全提醒</h3>
        <p>15 分钟内后台登录失败达到 5 次，或采购被保护规则拦截时提醒。此开关不影响订单和付款提醒。</p>
        {pushEndpoint ? <button type="button" className="wb-action" disabled={pushBusy || securityPush===null}
          aria-pressed={securityPush===true} onClick={async () => {
            setPushBusy(true);
            try {
              const data = await api("security-push",{endpoint:pushEndpoint,enabled:!securityPush});
              setSecurityPush(data.security===true);
              setAlert(data.security ? "已开启本机安全提醒" : "已关闭本机安全提醒，订单提醒保持开启");
            } catch { setAlert("设置失败，请重试"); } finally { setPushBusy(false); }
          }}>{securityPush===null ? "正在读取设置…" : securityPush ? "关闭本机安全提醒" : "开启本机安全提醒"}</button>
          : <p>请先在这台设备上开启手机推送。</p>}
        {emailConfigured === false && <div className="wb-email-setup" role="status">
          <strong>订单邮件提醒还未启用</strong>
          <span>配置 Gmail 的 Apps Script 或 Resend 后，可接收新订单和付款反馈。</span>
        </div>}
        {emailConfigured === true && <div className="wb-email-ready">
          <span>邮件提醒已连接 · 新订单和付款反馈将发送到店主邮箱</span>
          <button onClick={sendTestEmail} disabled={emailTestBusy}>{emailTestBusy ? "发送中…" : "发送测试邮件"}</button>
        </div>}
      </section>
    <section hidden={settingsTab!=="bridge"} className="wb-visitors"><h2>核对邮件部署地址</h2><p>从 Apps Script 管理部署中复制网页应用网址，在这里核对是否为工作台当前使用的地址。</p><form onSubmit={async e => { e.preventDefault(); setBridgeBusy(true); setBridgeResult(""); try { const data = await api("email-bridge-match", {url:bridgeUrl.trim()}); setBridgeResult(data.matches ? "匹配：这是工作台正在使用的部署。" : "不匹配：请检查其他部署。 "); } catch (error) { setBridgeResult(error instanceof Error ? error.message : "核对失败"); } finally { setBridgeBusy(false); } }}><input aria-label="网页应用网址" value={bridgeUrl} onChange={e => setBridgeUrl(e.target.value)} placeholder="粘贴以 /exec 结尾的网址" className="owner-bridge"/><button className="wb-primary" disabled={bridgeBusy || !bridgeUrl.trim()}>{bridgeBusy ? "正在核对…" : "核对地址"}</button></form>{bridgeResult && <p role="status">{bridgeResult}</p>}</section>
    <WorkspaceView active={section==="settings" && settingsTab==="tutorial"}>
      <ManualTemplateSettings/>
      {tutorial ? <TutorialEditor key={tutorial.updatedAt ?? "new"} tutorial={tutorial} onSaved={setTutorial}/> : !tutorialFailed && <p role="status">正在读取教程…</p>}
    </WorkspaceView>
    </div>
    {timelineOrder && <CustomerTimeline order={timelineOrder} onClose={() => setTimelineOrder(null)}/>}
    {historyOrder && <DeliveryHistory order={historyOrder} onClose={() => setHistoryOrder(null)}/>}
    {contactOrder && <dialog ref={contactDialog} className="wb-dialog wb-contact-dialog" onCancel={e => { if (contactBusy) e.preventDefault(); else setContactOrder(null); }} aria-labelledby="wb-contact-title"><button type="button" className="wb-close" aria-label="关闭" disabled={contactBusy} onClick={() => setContactOrder(null)}><X size={18}/></button><form onSubmit={contactBuyer}><h2 id="wb-contact-title">联系客户</h2><p className="wb-contact-intro">这是沟通邮件，发送后不会改变订单状态。交付账号请使用“手动发货”；正文会保存在“查看发货内容”。已交付请勿重复采购。</p><div className="wb-contact-recipient"><span>订单 {contactOrder.code}</span><button type="button" className="wb-copy-value" onClick={() => void copyOrderText(contactOrder,(contactOrder.product === "muse-token" ? contactOrder.contactEmail : contactOrder.target) || "","收件邮箱")}><span>{contactOrder.product === "muse-token" ? contactOrder.contactEmail : contactOrder.target}</span><Copy size={13}/></button>{copyFeedback?.orderId === contactOrder.id && <small role="status">{copyFeedback.message}</small>}</div><label htmlFor="wb-contact-message">邮件内容</label><textarea id="wb-contact-message" required maxLength={3000} rows={6} value={contactMessage} onChange={e => setContactMessage(e.target.value)} placeholder="例如：您好，您购买的商品暂时缺货，请联系我协商处理。"/><div className="wb-contact-hint"><span>请写明处理方式或你的联系方式</span><span>{contactMessage.length}/3000</span></div>{contactError && <p role="alert" className="wb-error">{contactError}</p>}<button className="wb-primary" disabled={contactBusy || !contactMessage.trim()}>{contactBusy ? "发送中…" : "发送邮件"}</button></form></dialog>}
    {selected && <dialog ref={dialog} className={`wb-dialog ${selected.status === "processing" ? "wb-complete-dialog" : "wb-verify-dialog"}`} onCancel={e => { if (busy) e.preventDefault(); else setSelected(null); }} aria-labelledby="wb-action-title"><button className="wb-close" aria-label="关闭" disabled={busy} onClick={() => setSelected(null)}><X size={18}/></button>
      <form onSubmit={save}><p className="wb-eyebrow">订单码 {selected.code}</p><h2 id="wb-action-title">{selected.status === "processing" ? "完成交付" : "核实收款"}</h2><p>{selected.title} · ¥{formatMoney(selected.amountCents)} · {selected.method === "wechat" ? "微信" : "支付宝"}</p><p className="wb-target">{needsInvite(selected) ? "账号邀请码" : "收件邮箱"}：<button type="button" className="wb-copy-value" onClick={() => void copyOrderText(selected,selected.target,needsInvite(selected) ? "邀请码" : "收件邮箱")}>{selected.target} <Copy size={13}/></button>{copyFeedback?.orderId === selected.id && <small role="status">{copyFeedback.message}</small>}</p>
        {selected.supplierPlan === "muse310" && selected.status !== "processing" && <p>确认到账后请到 16688 手动采购 {selected.quantity ?? 1} 份绝版号并手动发货。系统不会自动采购或发送邮件。</p>}
        {selected.status === "processing" ? <>{selected.product === "muse" && <><label>交付账号<input required value={delivery.email} maxLength={254} onChange={e => setDelivery({ ...delivery, email: e.target.value })}/></label><label>账号密码<input required value={delivery.password} maxLength={256} onChange={e => setDelivery({ ...delivery, password: e.target.value })}/></label><label>接码链接<input required type="url" pattern="https://.*" value={delivery.codeUrl} maxLength={1000} placeholder="https://…" onChange={e => setDelivery({ ...delivery, codeUrl: e.target.value })}/></label></>}<label className="wb-check"><input type="checkbox" required checked={checked} onChange={e => setChecked(e.target.checked)}/>{selected.product === "muse-token" ? "我已为此邀请码完成充值" : "我已核对账号资料，确认交付给买家"}</label></> : <><div className="wb-notice">请在收款账单中确认已收到 ¥{formatMoney(selected.amountCents)}，核对支付方式、精确到分的金额和付款时间。下单时间为 {new Date(selected.createdAt).toLocaleString()}。超时或同额款项请核对交易单号，勿重复认领。{selected.title === token30Title ? "确认后立即从 30 亿库存自动发卡，发出后不能取消。" : "确认后进入待交付，仍需单独操作发货。"}</div>{selected.title === token30Title && <label className="wb-check"><input type="checkbox" required checked={checked} onChange={e => setChecked(e.target.checked)}/>我已核对到账，确认自动发出 {selected.quantity ?? 1} 张 30 亿兑换码</label>}<label>支付交易单号（选填）<input minLength={6} maxLength={100} value={reference} onChange={e => setReference(e.target.value)} placeholder="可选：从收款账单中复制交易单号"/></label></>}
        {actionError && <p className="wb-error" role="alert">{actionError}</p>}<button className="wb-primary" disabled={(selected.status === "processing" || selected.title === token30Title) && !checked || busy}>{busy ? "保存中…" : selected.status === "processing" ? "确认已完成交付" : selected.title === token30Title ? "确认到账并自动发卡" : "确认已到账"}</button>
      </form>
    </dialog>}
    {catalogChoice && <dialog ref={catalogDialog} className="wb-dialog wb-source-dialog" onCancel={closeCatalog} aria-labelledby="wb-source-title"><button type="button" className="wb-close" aria-label="关闭" onClick={closeCatalog}><X size={18}/></button><h2 id="wb-source-title">货源详情</h2><p>{catalogChoice.title}</p>{catalogError && <p className="wb-error" role="alert">{catalogError}</p>}{(catalogError || catalogSources !== null) && <button className="wb-action" type="button" disabled={stockBusy} onClick={() => void refreshStock()}>{stockBusy ? "正在询价…" : "重新询价"}</button>}{!catalogSources && !catalogError && <p role="status">正在查询货源价格…</p>}{catalogSources && <><p>价格为当前询价，实际采购时以再次确认的金额为准。</p>{catalogSources.items.map(item=><article className="wb-source-item" key={item.goodsNo}><div><strong>{item.name}</strong><span className="wb-source-badge">{item.priority}</span></div><p>商品编号：{item.goodsNo}</p>
        {item.variantId && <>
          <p>规格编号：{item.variantId}</p>
          <p>商品：{item.productAvailable ? "可采购" : "不可采购"} · 规格：{item.variantAvailable ? "可采购" : "不可采购"}</p>
        </>}
        <div className="owner-cost-price"><b>{item.usd && "$" + item.usd}</b>参考单价：{item.unitPrice == null ? "暂未获取" : `¥${item.unitPrice.toFixed(2)} / 件`}</div><p>询价数量：{item.quoteQuantity} 件</p><p>本次询价：{item.total == null ? "暂未获取" : item.usd ? `$${item.usd}（参考约 ¥${item.total.toFixed(2)}）` : `¥${item.total.toFixed(2)}（含手续费）`}</p><small>库存：{item.stock == null || item.variantId ? item.quoteMessage || "未确认" : item.stock === 0 ? "缺货" : `${item.stock} 件`}</small>{item.balanceEnough === false && <small className="wb-error">运营钱包余额不足</small>}</article>)}</>}</dialog>}
    {costOrder && <dialog ref={costDialog} className="wb-dialog wb-mail-dialog" onCancel={e=>{if(costBusy)e.preventDefault();else setCostOrder(null);}}><button type="button" className="wb-close" aria-label="关闭" disabled={costBusy} onClick={()=>setCostOrder(null)}><X size={18}/></button><form onSubmit={saveCost}><h2>补录采购成本 · 订单 {costOrder.code}</h2>{costOrder.costSource==="provisional" && <p>当前暂定总成本 ¥{formatMoney(costOrder.costCents!)}，保存后按实际成本记账。</p>}<p>只需填写含手续费的总成本。毛利分佣订单缺少成本时暂停结算。佣金入账后，修改成本不会追溯调整已入账佣金。</p><label>实际采购总成本（元）<input required inputMode="decimal" value={costValue} onChange={e=>setCostValue(e.target.value)} placeholder="包含手续费"/></label><label>货源商（选填）<input maxLength={100} value={costSupplier} onChange={e=>setCostSupplier(e.target.value)} placeholder="例如：货源商名称"/></label><label>商品编号（选填）<input maxLength={100} value={costGoods} onChange={e=>setCostGoods(e.target.value)} placeholder="例如 G12345678"/></label>{costError && <p role="alert" className="wb-error">{costError}</p>}<button className="wb-primary" disabled={costBusy}>{costBusy?"保存中…":"保存成本"}</button></form></dialog>}
    {externalOrder && <dialog ref={externalDialog} className="wb-dialog wb-mail-dialog" onCancel={e => { if (externalBusy) e.preventDefault(); else setExternalOrder(null); }} aria-labelledby="wb-external-title">
      <button type="button" className="wb-close" aria-label="关闭" disabled={externalBusy} onClick={() => setExternalOrder(null)}><X size={18}/></button>
      <form onSubmit={confirmExternal}><h2 id="wb-external-title">确认已交付 · 订单 {externalOrder.code}</h2><p>{externalOrder.title}</p>{externalOrder.supplierPlan==="vietnamPlus30" && <p>本单如有预留，确认后将记为已用，请随后补录采购总成本。若未使用备货，请先在手动发货中释放预留。</p>}<p>客户邮箱：{externalOrder.product==="muse-token" ? externalOrder.contactEmail : externalOrder.target}</p><p>仅用于已通过“联系客户”或其他邮件交付的订单。请先检查发件箱及客户收件情况；此操作不会再次采购或发送邮件。</p>
        <label>核查备注<textarea required minLength={6} maxLength={500} rows={3} value={externalNote} onChange={e => setExternalNote(e.target.value)} placeholder="例如：已检查发件箱，客户确认收到商品。请勿填写密码或卡密。"/></label>
        <label className="wb-check"><input type="checkbox" required checked={externalChecked} onChange={e => setExternalChecked(e.target.checked)}/>我已核查，确认商品已交付给此客户</label>
        {externalError && <p className="wb-error" role="alert">{externalError}</p>}<button className="wb-primary" disabled={externalBusy || !externalChecked || externalNote.trim().length < 6}>{externalBusy ? "确认中…" : "确认完成，不重复发货"}</button>
      </form>
    </dialog>}
    {mailOrder && <dialog ref={mailDialog} className="wb-dialog wb-mail-dialog"
      onDragOver={e=>{if(e.dataTransfer.types.includes("Files")){e.preventDefault();e.dataTransfer.dropEffect="copy";setDraggingFiles(true);}}}
      onDragLeave={e=>{if(!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)))setDraggingFiles(false);}}
      onDrop={e=>{if(e.dataTransfer.types.includes("Files")){e.preventDefault();setDraggingFiles(false);addMailFiles(e.dataTransfer.files);}}}
      onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();addMailFiles(e.clipboardData.files);}}}
       onCancel={e => { if (changingMail) e.preventDefault(); else setMailOrder(null); }} aria-labelledby="wb-mail-title"><button className="wb-close" aria-label="关闭" disabled={changingMail} onClick={() => setMailOrder(null)}><X size={18}/></button>
      <form onSubmit={sendDelivery}><p className="wb-mail-stage">邮件交付 · 订单码 {mailOrder.code}</p><h2 id="wb-mail-title">{mailOrder.status === "complete" ? "再次发送邮件" : "手动发货"}</h2><p>收件人：<button type="button" className="wb-copy-value" onClick={() => void copyOrderText(mailOrder,mailRecipient,"收件邮箱")}>{mailRecipient} <Copy size={13}/></button>{copyFeedback?.orderId === mailOrder.id && <small role="status">{copyFeedback.message}</small>}</p><p>{mailOrder.status === "complete" ? "这笔订单保持已交付状态，可再次发送卡密、教程或附件。" : "发送成功后订单标记为已交付，之后仍可再次发送。"}</p>
        {mailNote && <SourceNote note={mailNote} />}
        {mailOrder.supplierPlan === "muse310" && mailOrder.status !== "complete" && <p>请核对 16688 采购记录，粘贴 {mailOrder.quantity ?? 1} 份完整的绝版老号、接码网址、30 次 CDK 和兑换链接。请勿使用新号。邮件自动附带绝版号兑换说明。</p>}
        {ledgerBusy && <p role="status">正在核对备货…</p>}
        {ledger && (!!ledger.enabled || stockIds) && <div className="wb-quick-guide wb-plus-order">
          <strong>Plus 备货 · 仅后台可见</strong>
          {stockIds ? <>
            <p>预留编号 {ledger.items.map(item=>stockCode(item.id)).join("、")} · 备货成本 ¥{formatMoney(stockCost)}</p>
            <label>本单代充总成本（元）<input required inputMode="decimal" value={extraCost} disabled={mailBusy || ledgerBusy}
              onChange={e=>setExtraCost(e.target.value)} placeholder="含手续费，随发货记账"/></label>
            {extraCents!==null && <p>采购总成本 ¥{formatMoney(stockCost+extraCents)} · 分佣前毛利 ¥{formatMoney(mailOrder.amountCents-stockCost-extraCents)}</p>}
            <button className="wb-action" type="button" disabled={mailPending} onClick={()=>void changeReservation("release")}>本单不用备货，释放预留</button>
          </> : <p>本单未预留 · 可用 {ledger.available} 份
            {ledger.available >= (mailOrder.quantity ?? 1) ? <button className="wb-action" type="button" disabled={mailPending} onClick={()=>void changeReservation("reserve")}>为本单预留</button> : " · 库存不足，可先补货或普通发货"}</p>}
        </div>}
        {mailOrder.product==="gpt" && mailOrder.status!=="complete" && !mailGoodsNo &&
          (quickGuide ? <div className="wb-quick-guide">
            <label>快捷发货模板<select disabled={mailBusy} value={useGuide?"manual":""} onChange={e=>setUseGuide(!!e.target.value)}>
              <option value="">普通发货 · 不附带模板</option><option value="manual">{quickGuide.title}</option>
            </select></label>
            {useGuide && <details open><summary>随邮件附带的图文 · {quickGuide.blocks.length} 段</summary>
              {quickGuide.blocks.map((block,i)=>block.type==="text"?<p key={i}>{block.content}</p>:
                <figure key={i}><Image unoptimized src={block.url} width={500} height={300} alt={block.caption || "教程图"}/><figcaption>{block.caption}</figcaption></figure>)}
            </details>}
          </div> : <p className="wb-file-help">{guideError?"快捷模板读取失败，仍可普通发货。":"可在「设置 → 发货教程」创建或启用 GPT 快捷模板。"}</p>)}
        <label>{mailOrder.status === "complete" ? "补发内容（可填写教程）" : "交付内容（必填）"}<textarea required={mailOrder.status !== "complete"} value={card} maxLength={4000} rows={6} placeholder={mailOrder.status === "complete" ? "填写要补发的教程或说明，也可仅发送附件" : "填写账号、卡密、链接或交付说明"} onChange={e => setCard(e.target.value)}/></label>
        {mailOrder.product === "gpt" && mailOrder.status !== "complete" && <><label>货源教程（选填）<select value={mailGoodsNo} onChange={e => { setUseGuide(false); setMailGoodsNo(e.target.value); setMailInstructions(mailSources.find(source => source.goodsNo === e.target.value)?.instructions || ""); }}><option value="">自行填写，不使用货源模板</option>{mailSources.map(source => <option key={source.goodsNo} value={source.goodsNo}>{source.goodsNo}</option>)}</select></label><label>{mailGoodsNo ? "该货源使用说明" : "补充说明（选填）"}<textarea required={!!mailGoodsNo} rows={3} maxLength={2000} value={mailInstructions} readOnly={!!mailSources.find(source => source.goodsNo === mailGoodsNo)?.instructions} onChange={e => setMailInstructions(e.target.value)} placeholder="可填写使用方法或兑换步骤"/></label></>}{mailOrder.product === "muse" && mailOrder.supplierPlan !== "muse310" && <label className="wb-mail-tutorial wb-check"><input type="checkbox" checked={includeTutorial} onChange={e => setIncludeTutorial(e.target.checked)}/><span><strong>附带默认教程</strong><small>{tutorial?.blocks.length ? `${tutorial.title} · ${tutorial.blocks.length} 段图文` : "教程尚未设置，勾选也不会附带内容"}</small></span></label>}
        <div className="wb-file-heading"><strong>订单专属附件</strong><span>支持粘贴截图 · 最多 4 个，单个 15 MB，合计 20 MB</span></div>
        {loadingMailFiles && <p className="wb-file-help" role="status">正在读取本单附件和使用说明…</p>}
        {mailFiles.map(file => <div className="wb-file-row" key={file.id}><label className="wb-check"><input type="checkbox" checked={selectedFileIds.includes(file.id)} onChange={event => setSelectedFileIds(current => event.target.checked ? [...current, file.id] : current.filter(id => id !== file.id))}/><span>{file.name} · {(file.size / 1_000_000).toFixed(1)} MB</span></label><button type="button" disabled={mailPending} aria-label={`删除附件 ${file.name}`} onClick={() => void removeMailFile(file.id)}><Trash2 size={15}/></button></div>)}
        <button type="button" className="wb-add-file wb-drop-files" data-drag={draggingFiles}
          disabled={mailBusy||removingFile} onClick={()=>mailPicker.current?.click()}>
          <Plus size={18}/>{draggingFiles?"松开即可上传":"拖入图片或短视频，或点击添加附件"}
        </button>
        <input hidden style={{display:"none"}} ref={mailPicker} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
          onChange={event=>{addMailFiles(event.target.files);event.target.value="";}}/>
        {uploadRows.map(({file,url,progress})=><div className="wb-upload-item" key={url} role="status">
          {file.type.startsWith("image/")?<span className="wb-upload-preview" style={{backgroundImage:`url("${url}")`}}/>:<span>视频</span>}
          <div>{file.name}<progress max={100} value={progress}/></div><span>{progress?progress+"%":"上传中…"}</span>
        </div>)}
        {attachmentReady === false && <p className="wb-file-help">暂未确认附件发信状态；可尝试发送，若失败会显示具体原因。</p>}
        {mailOrder.status === "complete" && <label className="wb-mail-tutorial wb-check"><input type="checkbox" checked={confirmFollowup} onChange={e=>setConfirmFollowup(e.target.checked)}/><span><strong>我确认向该客户补发以上内容</strong><small>本次只发送填写的内容、勾选的教程和附件，不会自动补发卡密或采购。</small></span></label>}
        {mailError && <p className="wb-error" role="alert">{mailError}</p>}{mailOrder.status !== "complete" && !card.trim() && <p className="wb-file-help">填写交付内容后即可发送。</p>}<button className="wb-primary wb-mail-submit" disabled={mailPending || (mailOrder.status === "complete" && !confirmFollowup) || (mailOrder.status === "complete" ? !card.trim() && !selectedFileIds.length && !(mailOrder.product === "muse" && includeTutorial && tutorial?.blocks.length) : !card.trim() || (mailOrder.product === "gpt" && !!mailGoodsNo && !mailInstructions.trim()))}>{mailBusy ? "发送中…" : mailOrder.status === "complete" ? "再次发送到买家邮箱" : "发送邮件并标记已交付"}</button>
      </form>
    </dialog>}
  </main>;
}

async function prepareTutorialImage(file: File): Promise<Blob> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("请选择 PNG、JPG 或 WebP 图片");
  if (file.size > 12_000_000) throw new Error("原图过大，请选择 12 MB 以内的图片");
  if (file.size <= 700_000) return file;
  const bitmap = await createImageBitmap(file);
  try {
    for (const width of [1500, 1100, 850]) {
      const ratio = Math.min(1, width / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio)); canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const context = canvas.getContext("2d"); if (!context) throw new Error("浏览器无法处理图片");
      context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("图片处理失败")), "image/jpeg", 0.78));
      if (blob.size <= 700_000) return blob;
    }
    throw new Error("图片压缩后仍超过 700 KB，请换一张更小的图片");
  } finally { bitmap.close(); }
}

type PlusLedger={
  firstId:number; lastId:number; enabled:number; available:number; reserved:number; used:number;
  items:{id:number;cost:number;createdAt:number;code?:string;usedAt?:number;extra?:number}[];
};
function stockCode(id:number){return "P"+String(id).padStart(5,"0");}
function parseCost(value:string){
  const cents=Math.round(Number(value)*100);
  return /^\d+(\.\d{1,2})?$/.test(value.trim()) && cents<=100000000 ? cents : null;
}

function PlusStockPanel(){
  const [data,setData]=useState<PlusLedger|null>(null);
  const [count,setCount]=useState(""),[price,setPrice]=useState("");
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const batch=useRef("");
  const sync=useCallback(async(input?:Record<string,unknown>)=>{
    setBusy(true);setMessage("");
    try {
      const result=await api("plus-stock",input) as PlusLedger;
      if (!Array.isArray(result?.items)) throw new Error("备货数据暂时无法读取，请刷新库存。");
      setData(result);
      if(input?.action==="add"){
        setMessage(result.firstId ? "入库完成 · "+stockCode(result.firstId)+" 至 "+stockCode(result.lastId)+"，请在本地对应备货。" : "入库完成");
        batch.current="";setCount("");setPrice("");
      }
    } catch(e){setMessage(e instanceof Error?e.message:"请刷新核对库存");}
    finally {setBusy(false);}
  },[]);
  useEffect(()=>{
    const initial=window.setTimeout(()=>void sync(),0);
    return ()=>window.clearTimeout(initial);
  },[sync]);
  return <details className="wb-plus-stock">
    <summary>GPT Plus · 手动备货 {data && <span>{data.enabled?"已启用":"已停用"} · 可用 {data.available} · 预留 {data.reserved} · 已用 {data.used}</span>}</summary>
    <p>仅用于 30 天质保商品。系统生成编号，请在本地对应每份备货。核款后按编号从小到大整单预留，停用后保留已有预留。</p>
    <div className="wb-tutorial-tools">
      {data && <button type="button" disabled={busy} onClick={()=>void sync({action:"toggle",enabled:!data.enabled})}>{data.enabled?"停用自动预留":"启用自动预留"}</button>}
      <button type="button" disabled={busy} onClick={()=>void sync()}>刷新库存</button>
    </div>
    {data && <form onSubmit={e=>{
      e.preventDefault();if(busy)return;
      const cost=parseCost(price);
      if(cost===null || cost>1000000 || !/^\d+$/.test(count) || +count<1 || +count>500){setMessage("请填写 1 至 500 份及有效的单份成本");return;}
      batch.current ||= crypto.randomUUID();
      void sync({action:"add",count:+count,cost,batch:batch.current});
    }}>
      <label>入库份数<input required disabled={busy} inputMode="numeric" placeholder="1 至 500" value={count} onChange={e=>{batch.current="";setCount(e.target.value);}}/></label>
      <label>单份成本（元）<input required disabled={busy} inputMode="decimal" placeholder="含手续费" value={price} onChange={e=>{batch.current="";setPrice(e.target.value);}}/></label>
      <button className="wb-primary" disabled={busy}>批量入库</button>
    </form>}
    {message && <p role="status">{message}</p>}
    {!!data?.items.length && <div className="wb-plus-list">
      <small>优先展示预留，再显示最新编号，最多 500 条。代充总成本每单只记一次。</small>
      {data.items.map(row=><div key={row.id}><strong>{stockCode(row.id)}</strong> <span>¥{formatMoney(row.cost)}</span>
        <span>{row.usedAt?"已用":row.code?"预留":"可用"} {row.code} {row.extra!=null && " · 代充 ¥"+formatMoney(row.extra)}</span>
        <small>{date(row.createdAt)} 入库</small></div>)}
    </div>}
  </details>;
}

function ManualTemplateSettings() {
  const [saved,setSaved]=useState<ManualTemplate|null|undefined>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const refresh=useCallback(async()=>{
    setError("");
    try {setSaved((await api("manual-template")).template ?? null);}
    catch {setError("快捷模板读取失败");}
  },[]);
  useEffect(()=>{
    const initial=window.setTimeout(()=>void refresh(),0);
    return ()=>window.clearTimeout(initial);
  },[refresh]);
  async function update(action:"delete"|"toggle") {
    if (!saved || busy || (action==="delete" && !window.confirm("删除快捷模板？已发送邮件及其中的图片链接不受影响。"))) return;
    setBusy(true);setError("");
    try {setSaved((await api("manual-template",{...saved,enabled:!saved.enabled,action})).template);}
    catch(cause){setError(cause instanceof Error?cause.message:"操作失败");}
    finally {setBusy(false);}
  }
  return <div className="wb-template-settings">
    {error && <p role="alert" className="wb-error">{error} <button type="button" onClick={refresh}>重新读取</button></p>}
    {saved!==undefined && <fieldset disabled={busy}>
      <TutorialEditor key={saved?.updatedAt ?? "new"} manual tutorial={saved ?? starterTemplate}
        onSaved={value=>{setSaved({...value,enabled:saved?.enabled ?? true});setError("");}}/>
      {saved && <div className="wb-tutorial-tools"><strong>{saved.enabled?"已启用":"已停用"}</strong>
        <button type="button" onClick={()=>void update("toggle")}>{saved.enabled?"停用模板":"启用模板"}</button>
        <button type="button" onClick={()=>void update("delete")}>删除模板</button></div>}
    </fieldset>}
  </div>;
}

function TutorialEditor({ tutorial, onSaved, manual=false }: { manual?:boolean; tutorial: Tutorial & {enabled?:boolean}; onSaved: (value: Tutorial) => void }) {
  const [draft, setDraft] = useState(tutorial), [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false), [uploading, setUploading] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  function replaceBlock(index: number, block: TutorialBlock) { setDraft(current => ({ ...current, blocks: current.blocks.map((item, i) => i === index ? block : item) })); }
  function removeBlock(index: number) { setDraft(current => ({ ...current, blocks: current.blocks.filter((_, i) => i !== index) })); }
  function moveBlock(index: number, direction: -1 | 1) {
    setDraft(current => { const blocks = [...current.blocks], target = index + direction; if (target < 0 || target >= blocks.length) return current; [blocks[index], blocks[target]] = [blocks[target], blocks[index]]; return { ...current, blocks }; });
  }
  const [dragging,setDragging]=useState(false);
  const [previews,setPreviews]=useState<string[]>([]);
  async function upload(files:FileList|null) {
    if (!files?.length || uploading || saving) return;
    const batch=Array.from(files);
    setError(""); setNotice("");
    if (draft.blocks.length+batch.length>30) {setError("文字和图片合计最多 30 段");return;}
    if(batch.some(file=>!file.size || file.size>12_000_000 || !["image/png","image/jpeg","image/webp"].includes(file.type))){
      setError("请选择 12 MB 以内的 PNG、JPG 或 WebP 图片");return;
    }
    const urls=batch.map(file=>URL.createObjectURL(file));
    setUploading(true); setPreviews(urls);
    async function send(file:File):Promise<TutorialBlock>{
      const image = await prepareTutorialImage(file);
      const response = await fetch(storeApiUrl("/api/admin/tutorial-image"), { method: "POST", headers: { "Content-Type": image.type }, body: image, credentials: "include", cache: "no-store", signal: AbortSignal.timeout(30000) });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.url) throw new Error(data?.message || "图片上传失败");
      return { type:"image", url:data.url, caption:"" };
    }
    try {
      const added:TutorialBlock[]=[], failures:string[]=[];
      for(let i=0;i<batch.length;i+=3){
        const results=await Promise.allSettled(batch.slice(i,i+3).map(send));
        results.forEach((result,k)=>{
          if(result.status==="fulfilled") added.push(result.value);
          else failures.push(batch[i+k].name+" · "+(result.reason?.message || "上传失败"));
        });
      }
      setDraft(current=>({...current,blocks:[...current.blocks,...added]}));
      if(failures.length) setError(failures.join("；"));
      if(added.length) setNotice("已添加 "+added.length+" 张图片，保存后生效");
    } finally {
      urls.forEach(url=>URL.revokeObjectURL(url));
      setPreviews([]);setUploading(false);
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault(); if (saving || uploading) return;
    setSaving(true); setError(""); setNotice("");
    try {
      if (manual) {
        const result = await api("manual-template",draft);
        onSaved(result.template); setEditing(false); return;
      }
      const saved = await api("tutorial", { title: draft.title, blocks: draft.blocks }) as Tutorial;
      onSaved(saved); setNotice("教程已保存，之后发送卡密时会自动附上"); setEditing(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "教程保存失败"); }
    finally { setSaving(false); }
  }
  return <section className="wb-tutorial"><div className="wb-tutorial-heading"><div><h2>{manual?"GPT 快捷发货模板":"成品账号图文教程"}</h2><p>{manual?"仅在首次手动发货时按需选择。只填通用说明，图片上传后可通过链接访问，请先脱敏。":"保存一次，之后发送成品账号卡密时自动附在邮件中。"}</p></div><button type="button" onClick={() => { setEditing(!editing); setError(""); setNotice(""); }}>{editing ? "收起编辑" : manual ? (draft.updatedAt?"编辑模板":"创建模板") : draft.updatedAt ? "编辑教程" : "创建教程"}</button></div>
    {!editing && <div className="wb-tutorial-summary">{manual && !draft.updatedAt ? "尚未创建。可从使用提醒和售后说明开始编辑。" : draft.blocks.length ? `${draft.title} · ${draft.blocks.length} 段图文 · 最后更新 ${date(draft.updatedAt)}` : "还没有教程。可以添加文字和上传图片。"}</div>}
    {editing && <form onSubmit={save} data-drag={dragging}
      onChange={()=>setError("")}
      onDragOver={e=>{if(e.dataTransfer.types.includes("Files")){e.preventDefault();setDragging(true);}}}
      onDragLeave={e=>{if(!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)))setDragging(false);}}
      onDrop={e=>{e.preventDefault();setDragging(false);void upload(e.dataTransfer.files);}}
      onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();void upload(e.clipboardData.files);}}}><label>{manual?"模板标题":"教程标题"}<input required maxLength={100} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })}/></label>
      {draft.blocks.map((block, index) => <div className="wb-tutorial-block" key={`${block.type}-${index}`}><div className="wb-tutorial-block-top"><strong>{block.type === "text" ? `文字 ${index + 1}` : `图片 ${index + 1}`}</strong><div><button type="button" aria-label="上移" disabled={index === 0} onClick={() => moveBlock(index, -1)}><ArrowUp size={15}/></button><button type="button" aria-label="下移" disabled={index === draft.blocks.length - 1} onClick={() => moveBlock(index, 1)}><ArrowDown size={15}/></button><button type="button" aria-label="删除段落" onClick={() => removeBlock(index)}><Trash2 size={15}/></button></div></div>
        {block.type === "text" ? <textarea required rows={manual?10:6} maxLength={2000} value={block.content} placeholder="输入操作步骤、注意事项…" onChange={event => replaceBlock(index, { type: "text", content: event.target.value })}/> : <><Image unoptimized src={block.url} width={500} height={300} alt={block.caption || `教程图片 ${index + 1}`}/><input aria-label={`图片 ${index + 1} 的说明`} maxLength={120} value={block.caption} placeholder="图片说明（选填）" onChange={event => replaceBlock(index, { ...block, caption: event.target.value })}/></>}
      </div>)}
      {previews.length>0 && <div role="status" className="wb-guide-previews">
        {previews.map(url=><span key={url} style={{backgroundImage:`url("${url}")`}}/>)}正在上传 {previews.length} 张图片
      </div>}
      <div className="wb-tutorial-tools"><button type="button" disabled={saving||uploading} onClick={() => setDraft(current => ({ ...current, blocks: [...current.blocks, { type: "text", content: "" }] }))}>+ 添加文字</button><label className="wb-guide-drop"><ImagePlus size={16}/>{dragging?"松开添加图片":"拖入、粘贴或点击添加图片"}<input multiple type="file" accept="image/png,image/jpeg,image/webp" disabled={saving||uploading} onChange={event => { void upload(event.target.files); event.target.value = ""; }}/></label><button className="wb-primary" disabled={saving || uploading || !draft.title.trim()}>{saving ? "保存中…" : manual ? "保存模板" : "保存教程"}</button></div>
    </form>}
    {error && <p className="wb-error" role="alert">{error}</p>}{notice && <p className="wb-tutorial-notice" role="status">{notice}</p>}
  </section>;
}

function HongyunPanel({ products }: { products: CatalogProduct[] }) {
  const credential = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLInputElement>(null);
  const [id,setId] = useState("");
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState("");
  const [demo,setDemo] = useState("TEST-OK-0001");
  const [costs,setCosts] = useState<Record<string,string>>({});
  const matches = products.filter(p => p.key === "philippinesTopup" ||
    (p.key.startsWith("custom:") && p.category === "GPT" && p.title === "GPT Pro 100 美元档 · 30 天直充"));

  async function run(action: "me" | "check" | "sandbox" | "lookup") {
    if (busy) return;
    const order = action === "sandbox" ? "demo-" + crypto.randomUUID() : id.trim();
    if (action === "sandbox") setId(order);
    setBusy(true);
    setResult("");
    try {
      const data = await api("hongyun", {
        action, key: credential.current?.value.trim(),
        id: action === "sandbox" || action === "lookup" ? order : undefined,
        value: action === "check" ? card.current?.value.trim() : action === "sandbox" ? demo : undefined,
      });
      setResult(data.message);
    } catch (error) {
      setResult(error instanceof Error ? error.message : "结果未确认，请查单");
    } finally {
      if (card.current) card.current.value = "";
      setBusy(false);
    }
  }

  return <section className="goods-sheet hy-tools">
    <h2>鸿运充值 <small>API v3</small></h2>
    <p>上游按卡密识别套餐，未提供购卡报价。填入实际进价可试算毛利，不会改动售价或发货渠道。</p>
    <div className="hy-grid">{matches.map(p=>{
      const price=p.priceCents ?? 0;
      const value=costs[p.key] ?? (p.provisionalUnitCents==null ? "" : String(p.provisionalUnitCents/100));
      const cost=Number(value);
      return <article key={p.key}>
        <strong>{p.title}</strong>
        <small>{p.key==="philippinesTopup" ? p.provisionalUnitCents!=null ? "Plus 月付 · 商品成本，可修改试算" : "Plus 月付 · 已有采购渠道" : "Pro 直充 · 需核对卡种、倍率和质保"}</small>
        <div>售价 ¥{formatMoney(price)} · 目标毛利 20% 时进价上限 ¥{formatMoney(Math.floor(price*0.8))}</div>
        <label>每张进价（元）<input type="number" min="0" step="0.01" value={value}
          onChange={e=>setCosts({...costs,[p.key]:e.target.value})}/></label>
        {value && cost>=0 && price>0 && <output>单份毛利 ¥{((price/100)-cost).toFixed(2)} · {((1-cost*100/price)*100).toFixed(1)}%</output>}
      </article>;
    })}</div>
    <small>另支持 Go 月付、Pro 5x / 20x / 50x、Codex 250 / 500 / 1000 / 2500 点。点数与手机接码是不同商品。</small>
    <h3>连接与验卡</h3>
    <p>仅限鸿运商户密钥和鸿运卡。临时密钥仅在当前面板使用，留空使用服务端配置。请勿输入买家登录资料。</p>
    <fieldset disabled={busy}>
      <label>临时密钥<input type="password" autoComplete="off" ref={credential}/><button type="button" onClick={()=>run("me")}>验证连接</button></label>
      <label>单张卡密<input type="password" autoComplete="off" ref={card}/><button type="button" onClick={()=>run("check")}>只读验卡</button></label>
      <label>免费沙箱<select value={demo} onChange={e=>setDemo(e.target.value)}>
        <option value="TEST-OK-0001">模拟成功</option><option value="TEST-FAIL-0001">模拟失败</option><option value="TEST-VERIFY-0001">模拟核验</option>
      </select><button type="button" onClick={()=>run("sandbox")}>提交测试</button></label>
      <label>鸿运单号<input value={id} onChange={e=>setId(e.target.value)}/><button type="button" disabled={!id.trim()} onClick={()=>run("lookup")}>查询状态</button></label>
    </fieldset>
    <output role="status">{busy?"连接中…":result}</output>
  </section>;
}

function PromotionEditor({item,close,onSaved}:{item:CatalogProduct;close:()=>void;onSaved:()=>void}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const end = item.promotion && new Date(item.promotion.endsAt);
  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  },[]);
  async function save(enabled:boolean) {
    const form = new FormData(modal.current!.querySelector("form")!);
    const price = String(form.get("price") ?? "").trim();
    const priceCents = Math.round(Number(price)*100);
    if (enabled && (!/^\d+(?:\.\d{1,2})?$/.test(price) || priceCents < 1 || priceCents >= (item.priceCents ?? 0))) {
      setError("请输入低于日常售价的优惠价，最低 0.01 元，最多两位小数。");
      return;
    }
    setBusy(true);
    try {
      await api("product-promotion",{key:item.key,enabled,priceCents,label:form.get("label"),endsAt:new Date(String(form.get("end"))).getTime()});
      onSaved();
    } catch(err) {
      setError(err instanceof Error ? err.message : "保存失败");
      setBusy(false);
    }
  }
  return <dialog className="goods-entry" ref={modal} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header><div><h2>限时优惠</h2><p>{item.title}</p></div><button type="button" disabled={busy} onClick={close} aria-label="关闭">×</button></header>
    <form onSubmit={e=>{e.preventDefault();void save(true);}}><fieldset disabled={busy}>
      <label>优惠价（元） · 日常售价 ¥{formatMoney(item.priceCents ?? 0)}
        <input name="price" required inputMode="decimal" placeholder="输入优惠单价"
          defaultValue={item.promotion?.priceCents ? formatMoney(item.promotion.priceCents) : ""}/>
      </label>
      <label>促销文案<input name="label" required maxLength={10} defaultValue={item.promotion?.label ?? "限时优惠"}/></label>
      <label>截止时间（本机时间）<input name="end" type="datetime-local" required defaultValue={end ? new Date(end.getTime()-end.getTimezoneOffset()*60000).toISOString().slice(0,16) : ""}/></label>
      <small>保存后立即按优惠价销售。到期或提前结束后恢复日常售价，已下单金额不变。</small>
      {["museWarranty","vietnamPlus30"].includes(item.key) && <small>优惠价与支付宝直连定价不一致时，将使用普通收款码并按尾数核款。</small>}
      {error && <p role="alert">{error}</p>}
    </fieldset><footer>
      {item.promotion && <button type="button" disabled={busy} onClick={()=>void save(false)}>结束优惠</button>}
      <button type="button" disabled={busy} onClick={close}>取消</button>
      <button className="wb-primary" disabled={busy}>保存优惠</button>
    </footer></form>
  </dialog>;
}

function PriceEditor({item,close,onSaved}:{item:CatalogProduct;close:()=>void;onSaved:(notice:string)=>void}) {
  const modal=useRef<HTMLDialogElement>(null);
  const [value,setValue]=useState(item.priceCents==null?"":formatMoney(item.priceCents));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const valid=/^\d+(?:\.\d{1,2})?$/.test(value.trim());
  const cents=valid?Math.round(Number(value.trim())*100):null;
  useEffect(()=>{const el=modal.current!;el.showModal();return ()=>el.close();},[]);
  async function save(e:FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!valid || cents==null || cents<1 || cents>100000000) { setError("请输入 0.01 至 1,000,000 之间的售价（最多两位小数）"); return; }
    setBusy(true); setError("");
    try {
      await api("product-price",{key:item.key,priceCents:cents});
      onSaved("商品售价已更新");
    } catch(err) {setError(err instanceof Error?err.message:"保存失败");setBusy(false);}
  }
  return <dialog className="goods-entry" ref={modal} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header><div><h2>修改售价</h2><p>{item.title}</p></div><button type="button" aria-label="关闭" disabled={busy} onClick={close}>×</button></header>
    <form onSubmit={save}><fieldset disabled={busy}>
      <label>商品售价（元）<input type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" required value={value} placeholder="例如 12.00" onChange={e=>setValue(e.target.value)}/></label>
      <small>保存后立即同步商城前端展示价、新订单结算金额及代理端售价；不影响已生成的历史订单。</small>
      {item.provisionalUnitCents!=null && cents!=null && <p>商品成本 ¥{formatMoney(item.provisionalUnitCents)}　分佣前毛利 ¥{formatMoney(cents-item.provisionalUnitCents)}</p>}
      {error && <p role="alert">{error}</p>}
    </fieldset><footer><button type="button" disabled={busy} onClick={close}>取消</button><button className="wb-primary" disabled={busy}>保存售价</button></footer></form>
  </dialog>;
}

function CostEditor({item,close,onSaved}:{item:CatalogProduct;close:()=>void;onSaved:(notice:string)=>void}) {
  const modal=useRef<HTMLDialogElement>(null);
  const [index,select]=useState(-1);
  const [value,setValue]=useState(item.provisionalUnitCents==null?"":formatMoney(item.provisionalUnitCents));
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const batch=item.batches[index];
  const allBatches=index===-2;
  const stockCount=item.batches.reduce((total,batch)=>total+batch.available,0);
  const cents=value.trim()===""?null:Math.round(Number(value)*100);
  useEffect(()=>{const el=modal.current!;el.showModal();return ()=>el.close();},[]);
  async function save(e:FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result=await api("product-supply",{
        key:item.key, action:allBatches?"all-batches":batch?"batch":"cost",
        product:batch?.product, tradeNo:batch?.tradeNo, unitCents:cents,
      });
      onSaved(allBatches || batch ? "已更新 "+result.updated+" 份卡密的成本" : cents==null ? "已清除手动成本" : "已保存手动成本");
    } catch(err) {setError(err instanceof Error?err.message:"保存失败");setBusy(false);}
  }
  return <dialog className="goods-entry" ref={modal} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header><div><h2>修改成本</h2><p>{item.title}</p></div><button type="button" aria-label="关闭" disabled={busy} onClick={close}>×</button></header>
    <form onSubmit={save}><fieldset disabled={busy}>
      <label>修改范围<select value={index} onChange={e=>{
        const i=Number(e.target.value), b=item.batches[i];
        const cost=b ? b.low===b.high && b.priced===b.available ? b.low : null : i===-1 ? item.provisionalUnitCents : null;
        select(i);setValue(cost==null?"":formatMoney(cost));setError("");
      }}>
        <option value="-1">商品手动成本 · 仅新订单</option>
        {stockCount>0 && <option value="-2">全部库存批次 · {item.batches.length} 批 · {stockCount} 份</option>}
        {item.batches.map((b,i)=><option key={i} value={i}>批次 {i+1} · {b.available} 份 · {b.tradeNo.slice(-12)}</option>)}
      </select></label>
      <small>{allBatches ? "统一修改各批次尚未分配的卡密，覆盖这些卡密已有的单价。已分配卡密和商品手动成本不变。" : batch ? "仅修改这批尚未分配的卡密，已有单价也会替换。批次 "+batch.tradeNo : "新订单按此单价计算成本和分成，发货时保持不变。清空后恢复按实际采购或出库成本核算。"}</small>
      <label>每份成本（元）<input type="number" inputMode="decimal" min="0" max="1000000" step="0.01" required={allBatches || !!batch} value={value} placeholder="未设置" onChange={e=>setValue(e.target.value)}/></label>
      {item.priceCents!=null && <p>售价 ¥{formatMoney(item.priceCents)}　分佣前毛利 {cents==null?"待核实":"¥"+formatMoney(item.priceCents-cents)}</p>}
      {error && <p role="alert">{error}</p>}
    </fieldset><footer><button type="button" disabled={busy} onClick={close}>取消</button><button className="wb-primary" disabled={busy}>保存成本</button></footer></form>
  </dialog>;
}

function catalogGroup(product: CatalogProduct) {
  return displaySection(product.key,product.category);
}

function sortCatalog(products:CatalogProduct[], order:DisplayOrder) {
  const geminiRows = [
    ...products.filter(p=>catalogGroup(p)==="Gemini" && p.editable),
    ...products.filter(p=>catalogGroup(p)==="Gemini" && !p.editable),
  ];
  const gptRows = byDisplayOrder(
    products.filter(p=>catalogGroup(p)==="GPT"),
    ["vietnamPlus30","philippinesTopup"],
    p=>p.key,
  );
  const defaults:DisplayOrder = {
    Muse:["museWarranty","museOld","muse310"],
    GPT:byTierOrder(gptRows,p=>p.title).map(p=>p.key),
    Gemini:byTierOrder(geminiRows,p=>p.title).map(p=>p.key),
    Claude:products.filter(p=>catalogGroup(p)==="Claude" && /kyc|门户验证/i.test(p.title)).map(p=>p.key),
  };
  return [...new Set(products.map(catalogGroup))].flatMap(section=>{
    const rows = products.filter(p=>catalogGroup(p)===section);
    const fallback = defaults[section] ?? (hasTierProducts(rows,p=>p.title) ? byTierOrder(rows,p=>p.title).map(p=>p.key) : undefined);
    return byDisplayOrder(rows,order[section] ?? fallback,p=>p.key);
  });
}

function SourceNote({note}:{note:string}) {
  const [copied,setCopied] = useState("");
  return <aside className="supply-note">
    <b>货源备注 · 仅店主可见</b>
    <div>{note.split(/(https?:\/\/[^\s<>"'，。；、（）【】]+)/gi).map((text,index)=>
      index%2 ? <a key={index} href={text} target="_blank" rel="noopener noreferrer">{text}</a> : text)}</div>
    <button type="button" onClick={async()=>{
      try { await navigator.clipboard.writeText(note); setCopied("已复制"); }
      catch { setCopied("请选中文字复制"); }
    }}>{copied || "复制备注"}</button>
  </aside>;
}

function RankRows({rows,busy,onMove}:{rows:CatalogProduct[];busy:boolean;onMove:(from:number,to:number)=>void}) {
  const [dragging,setDragging]=useState<number|null>(null);
  const [over,setOver]=useState<number|null>(null);
  return <div className="catalog-sort-list">{rows.map((row,index)=>{
    const tier=tierLabel(row.title);
    const state=row.saleState && row.saleState!=="normal" ? saleLabels[row.saleState] : "";
    return <div className="catalog-sort-row" key={row.key}
      draggable={!busy}
      data-dragging={dragging===index || undefined}
      data-drop-target={over===index && dragging!==null && dragging!==index || undefined}
      onDragStart={event=>{
        setDragging(index);
        event.dataTransfer.effectAllowed="move";
        event.dataTransfer.setData("text/plain",String(index));
      }}
      onDragOver={event=>{
        if (busy || dragging===null) return;
        event.preventDefault();
        event.dataTransfer.dropEffect="move";
        if (over!==index) setOver(index);
      }}
      onDrop={event=>{
        event.preventDefault();
        const from=dragging ?? Number(event.dataTransfer.getData("text/plain"));
        setDragging(null);
        setOver(null);
        if (!busy && Number.isInteger(from) && from>=0 && from<rows.length && from!==index) onMove(from,index);
      }}
      onDragEnd={()=>{setDragging(null);setOver(null);}}
    >
      <span className="rank-grip" aria-hidden="true" title="拖拽调整排位"><GripVertical size={15}/></span>
      <select className="rank-select" aria-label={row.title+" 排位"} disabled={busy} value={index}
        onChange={event=>onMove(index,Number(event.target.value))}>
        {rows.map((_,pos)=><option key={pos} value={pos}>第 {pos+1} 位</option>)}
      </select>
      <div className="rank-item-meta">
        <strong>{row.title}</strong>
        <div className="rank-item-tags">
          {tier && <span className="rank-tier">{tier}</span>}
          {row.priceCents!=null && <span className="rank-price">¥{formatMoney(row.priceCents)}</span>}
          {state && <span className="rank-state" data-state={row.saleState}>{state}</span>}
        </div>
      </div>
      <div className="rank-row-actions">
        <button type="button" disabled={busy || !index} onClick={()=>onMove(index,0)}>置顶</button>
        <button type="button" disabled={busy || !index} aria-label={"上移 "+row.title} onClick={()=>onMove(index,index-1)}><ArrowUp size={16}/></button>
        <button type="button" disabled={busy || index===rows.length-1} aria-label={"下移 "+row.title} onClick={()=>onMove(index,index+1)}><ArrowDown size={16}/></button>
      </div>
    </div>;
  })}</div>;
}

function ProductOrderSection({section,rows:serverRows,refresh}:{section:string;rows:CatalogProduct[];refresh:()=>void}) {
  const keySignature=serverRows.map(row=>row.key).slice().sort().join("\n");
  const [draft,setDraft]=useState<{signature:string;keys:string[]}|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const activeKeys=draft && draft.signature===keySignature ? draft.keys : null;
  const rows=activeKeys ? byDisplayOrder(serverRows,activeKeys,row=>row.key) : serverRows;
  const dirty=activeKeys!==null && activeKeys.some((key,index)=>key!==serverRows[index]?.key);
  const canTierSort=hasTierProducts(rows,row=>row.title);
  function updateKeys(nextKeys:string[], noticeText:string) {
    setDraft({signature:keySignature,keys:nextKeys});
    setError("");
    setMessage(noticeText);
  }
  function move(from:number,to:number) {
    if (from===to || to<0 || to>=rows.length) return;
    const next=rows.map(row=>row.key);
    next.splice(to,0,...next.splice(from,1));
    updateKeys(next,"排位已调整，点击「保存排位」生效");
  }
  function sortByTier() {
    const next=byTierOrder(rows,row=>row.title).map(row=>row.key);
    const changed=next.some((key,index)=>key!==rows[index]?.key);
    if (!changed) {
      setError("");
      setMessage("当前已按 Plus → Pro → Ultra 等级排列");
      return;
    }
    updateKeys(next,"已按 Plus → Pro → Ultra 等级重排，点击「保存排位」生效");
  }
  async function save() {
    if (busy || !dirty) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("catalog-preferences",{action:"order",section,keys:rows.map(row=>row.key)});
      setDraft(null);
      setMessage(section+" 商品排位已保存，刷新商城即可看到新顺序");
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试");
    } finally {
      setBusy(false);
    }
  }
  return <article className="rank-card">
    <header className="rank-card-head">
      <div>
        <h3>{section} <small>{rows.length} 款</small></h3>
        {canTierSort && <p>支持按等级一键排序（Plus → Pro → Ultra 5x/10x/20x）或手动调整</p>}
      </div>
      <div className="rank-card-actions">
        {canTierSort && <button type="button" className="rank-tier-btn" disabled={busy} onClick={sortByTier}>按等级排序</button>}
        {dirty && <button type="button" disabled={busy} onClick={()=>{setDraft(null);setMessage("");setError("");}}>还原</button>}
        <button type="button" className="wb-primary" disabled={busy || !dirty} onClick={()=>void save()}>{busy?"保存中…":"保存排位"}</button>
      </div>
    </header>
    <RankRows rows={rows} busy={busy} onMove={move}/>
    {error && <p role="alert" className="rank-alert">{error}</p>}
    {message && !error && <p role="status" className="rank-status">{message}</p>}
  </article>;
}

function ProductOrderPanel({products,groups,refresh}:{products:CatalogProduct[];groups:string[];refresh:()=>void}) {
  const [selected,setSelected]=useState("");
  const sections=groups
    .map(name=>({name,rows:products.filter(p=>catalogGroup(p)===name)}))
    .filter(section=>section.rows.length>1);
  const activeSection=sections.some(s=>s.name===selected) ? selected : "";
  const shown=activeSection ? sections.filter(s=>s.name===activeSection) : sections;
  return <section className="wb-visitors rank-panel">
    <div className="wb-visitor-heading">
      <div>
        <h2>分类内商品排位</h2>
        <p>控制每个分类下商品在商城卡片中的展示先后顺序。可下拉选位、拖拽或点击按钮调整，含等级商品支持一键按 Plus → Pro → Ultra 排序。</p>
      </div>
    </div>
    {sections.length>1 && <div className="goods-filters rank-filters">
      <button type="button" aria-pressed={!activeSection} onClick={()=>setSelected("")}>全部分类 · {sections.length}</button>
      {sections.map(s=><button type="button" key={s.name} aria-pressed={activeSection===s.name} onClick={()=>setSelected(s.name)}>{s.name} · {s.rows.length}</button>)}
    </div>}
    {shown.length ? <div className="rank-cards">
      {shown.map(section=><ProductOrderSection key={section.name} section={section.name} rows={section.rows} refresh={refresh}/>)}
    </div> : <p role="status">暂无需要排序的多商品分类。</p>}
  </section>;
}

type CatalogEdit = {kind:"order"; section:string; rows:CatalogProduct[]} | {kind:"note"; item:Pick<CatalogProduct,"title"|"key"|"sourceNote">};

function CatalogDialog({edit,close,saved}:{edit:CatalogEdit;close:()=>void;saved:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  const [rows,setRows]=useState(edit.kind==="order" ? edit.rows : []);
  const [note,setNote]=useState(edit.kind==="note" ? edit.item.sourceNote ?? "" : "");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [hint,setHint]=useState("");
  useEffect(()=>{ref.current?.showModal();},[]);
  function move(from:number,to:number) {
    if (from===to || to<0 || to>=rows.length) return;
    const next=rows.slice();
    next.splice(to,0,...next.splice(from,1));
    setRows(next);
    setHint("");
  }
  function sortByTier() {
    const next=byTierOrder(rows,row=>row.title);
    const changed=next.some((row,index)=>row.key!==rows[index]?.key);
    setRows(next);
    setHint(changed ? "已按 Plus → Pro → Ultra 等级排列，点击「保存排序」生效" : "当前已按 Plus → Pro → Ultra 等级排列");
  }
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("catalog-preferences",edit.kind==="note"
        ? {action:"note",key:edit.item.key,note}
        : {action:"order",section:edit.section,keys:rows.map(row=>row.key)});
      saved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试");
      setBusy(false);
    }
  }
  const canTierSort=edit.kind==="order" && hasTierProducts(rows,row=>row.title);
  return <dialog ref={ref} className="catalog-edit" aria-labelledby="catalog-edit-title"
    onCancel={event=>{event.preventDefault();if(!busy)close();}}>
    <h2 id="catalog-edit-title">{edit.kind==="note" ? "货源备注" : edit.section+" · 商品排位"}</h2>
    {edit.kind==="note" ? <>
      <strong>{edit.item.title}</strong>
      <p>仅店主可见，手动发货时可查看。不会发送给买家。</p>
      <textarea aria-label="货源备注" maxLength={2000} value={note} disabled={busy}
        onChange={event=>setNote(event.target.value)} placeholder={"货源店铺或联系人\n采购网址（含 https://）\n购买规格、采购流程和售后说明"} />
      <small>请勿填写密码、密钥或买家资料。留空保存可清除备注。{note.length} / 2000</small>
    </> : <>
      <div className="catalog-edit-bar">
        <p>从上到下为商店展示顺序。保存后，上架状态和发货设置保持不变。</p>
        {canTierSort && <button type="button" className="rank-tier-btn" disabled={busy} onClick={sortByTier}>按等级排序（Plus → Pro → Ultra）</button>}
      </div>
      {hint && <p role="status" className="rank-status">{hint}</p>}
      <RankRows rows={rows} busy={busy} onMove={move}/>
    </>}
    {error && <p role="alert">{error}</p>}
    <footer><button type="button" disabled={busy} onClick={close}>取消</button>
      <button type="button" disabled={busy} onClick={save}>{busy?"保存中…":edit.kind==="order"?"保存排序":"保存备注"}</button>
    </footer>
  </dialog>;
}

function GoodsPanel({ products, onSaleChanged, inactive, other, prices, busy, checked, refresh, inspect }: {
  onSaleChanged: (key:string,state:SaleState)=>void;
  inactive: (EditableProduct & {sourceNote?:string})[];
  products: CatalogProduct[]; other: StockBatch[]; prices: StockResults; busy: boolean;
  checked: number | null; refresh: () => void; inspect: (key: string) => void;
}) {
  const [tab, setTab] = useState("sale");
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [catalogEdit,setCatalogEdit]=useState<CatalogEdit|null>(null);
  const [editingCost,setEditingCost]=useState<CatalogProduct|null>(null);
  const [promoItem,setPromoItem]=useState<CatalogProduct|null>(null);
  const [editingPrice,setEditingPrice]=useState<CatalogProduct|null>(null);
  const [switching,setSwitching]=useState("");
  const [savingSale,setSavingSale] = useState("");
  async function changeSale(p:CatalogProduct,state:SaleState) {
    if (savingSale || p.saleState === state) return;
    setSavingSale(p.key);
    setNotice("");
    try {
      await api("product-sale-state",{key:p.key,state});
      onSaleChanged(p.key,state);
      setNotice(p.title + " · " + saleLabels[state] + (state==="normal" ? "，已恢复原有库存规则。" : "，已停止接收新订单，已有订单不受影响。"));
      refresh();
    } catch(err) {
      window.alert(err instanceof Error ? err.message : "销售状态未确认，请刷新核对");
    } finally { setSavingSale(""); }
  }
  async function toggleUpstream(p:CatalogProduct) {
    const enabled=!p.upstreamEnabled;
    if (switching || !window.confirm(p.title+"\n"+(enabled?"开启上游后，库存不足时可询价采购。":"关闭后仅用本店库存或手动交付。已提交上游的采购不会撤销。"))) return;
    setSwitching(p.key);
    try {await api("product-supply",{key:p.key,action:"upstream",enabled});setNotice(p.title+(enabled?" 已开启上游":" 已关闭上游"));refresh();}
    catch(err){window.alert(err instanceof Error?err.message:"操作未确认，请刷新核对");}
    finally{setSwitching("");}
  }
  const [entry,setEntry] = useState<{item:CatalogProduct;editing:boolean} | null>(null);
  const [selection, select] = useState<{title:string; batches:StockBatch[]; index:number} | null>(null);
  const [editor,setEditor]=useState<{item:EditableProduct|null}|null>(null);
  const [notice,setNotice]=useState("");
  const [showInactive,setShowInactive]=useState(false);
  const groups = [...new Set(["Muse","Muse Token","GPT","Gemini","Claude","GPT 接码","Gmail","Mail.com",...products.map(catalogGroup)])];
  const icons = [Boxes, Coins, Bot, Sparkles, Package, Mail];
  function saved(title:string, active:boolean) {
    setEditor(null);
    setFilter("");
    setQuery("");
    setShowInactive(!active);
    setNotice("「"+title+"」已保存"+(active?"并上架":"，可在「未上架」中重新编辑"));
    refresh();
  }
  const stock = products.filter(p => (p.inventory?.available ?? 0)>0);
  function unavailable(p:CatalogProduct){
    if(p.inventory?.available) return false;
    if(p.fulfillment==="inventory" || p.upstreamEnabled===false) return true;
    const quote=prices[p.key]?.find(q=>q.goodsNo===p.supplier);
    return p.fulfillment==="leadxus" && quote && ["disabled","missing"].includes(stockState(quote));
  }
  const shortages=products.filter(p=>unavailable(p) || (p.saleState && p.saleState!=="normal"));
  const unpriced=products.filter(p=>p.inventory && p.inventory.available>p.inventory.priced && p.provisionalUnitCents==null);
  const term = query.trim().toLowerCase();
  const extras = other.filter(b => (filter!=="stock" || (!b.expired && b.available>0)) && (!term || [b.tradeNo,b.product].some(v=>v.toLowerCase().includes(term))));
  const visible = products.filter(p => (!filter || (filter === "stock" ? stock.includes(p) : filter==="short" ? shortages.includes(p) : filter==="cost" ? unpriced.includes(p) : "group:"+catalogGroup(p) === filter))
    && [p.title,p.supplier,p.category,p.sourceNote,...p.batches.map(b=>b.tradeNo)].some(text=>text?.toLowerCase().includes(term)));
  function open(title: string, batches: StockBatch[]) {
    select({ title, batches, index: Math.max(0,batches.findIndex(b=>b.tradeNo.toLowerCase().includes(term))) });
  }
  const tabs = [
    { key:"sale", label:"在售商品", icon:Store },
    { key:"import", label:"采购入库", icon:PackagePlus },
    { key:"hongyun", label:"鸿运充值", icon:Coins },
    { key:"manage", label:"分类排序", icon:SlidersHorizontal },
    { key:"rank", label:"商品排位", icon:ArrowUpDown },
  ];
  return <div className="goods-panel">
    {catalogEdit && <CatalogDialog edit={catalogEdit} close={()=>setCatalogEdit(null)} saved={()=>{
      setNotice(catalogEdit.kind==="order" ? "已保存商品展示顺序" : "货源备注已保存");
      setCatalogEdit(null);
      refresh();
    }}/>}
    <nav aria-label="商品工作区">{tabs.map(({key,label,icon:Icon})=>
      <button type="button" key={key} aria-pressed={tab===key} onClick={()=>{ if (tab!=="sale" && key==="sale") refresh(); setTab(key); }}><Icon size={17}/>{label}</button>)}</nav>
    {tab==="hongyun" && <HongyunPanel products={products}/>}
    {tab==="sale" && <section className="goods-sheet">
      <div className="goods-toolbar">
        <h2>在售商品 <small>{products.length}</small></h2>
        <label><Search size={17}/><input type="search" aria-label="搜索商品、货源备注或采购单号" placeholder="商品、货源备注或采购单号" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <button type="button" disabled={busy} onClick={refresh}><RefreshCw size={15}/>{busy?"询价中":"刷新采购价"}</button>
        <button type="button" className="goods-create" onClick={()=>setEditor({item:null})}><Plus size={16}/>添加商品</button>
      </div>
      <div className="goods-filters">
        <button aria-pressed={!filter} onClick={()=>setFilter("")}><LayoutGrid size={15}/>全部</button>
        {groups.map((name,i)=>{
          const Icon=icons[i] ?? Package;
          return products.some(p=>catalogGroup(p)===name) && <button key={name} aria-pressed={filter==="group:"+name} onClick={()=>setFilter("group:"+name)}><Icon size={15}/>{name}</button>;
        })}
        <button className="goods-inventory-filter" aria-pressed={filter==="stock"} onClick={()=>setFilter("stock")}><Warehouse size={15}/>本店有货 · {stock.length}</button>
        <button className="desk-warning" aria-pressed={filter==="short"} onClick={()=>setFilter("short")}>缺货或暂停 · {shortages.length}</button>
        <button aria-pressed={filter==="cost"} onClick={()=>setFilter("cost")}>库存待补成本 · {unpriced.length}</button>
        {(query || filter) && <button className="desk-reset" onClick={()=>{setFilter("");setQuery("");}}>清空筛选</button>}
        {inactive.length>0 && <button aria-expanded={showInactive} onClick={()=>setShowInactive(!showInactive)}>未上架 · {inactive.length} 款<ChevronDown size={14}/></button>}
      </div>
      {notice && <div role="status" className="goods-saved">{notice}<button type="button" aria-label="关闭提示" onClick={()=>setNotice("")}><X size={14}/></button></div>}
      {showInactive && inactive.length>0 && <section className="goods-inactive">
        <h3>未上架</h3>
        {inactive.map(p=><article key={p.id}>
          <div><strong>{p.title}</strong><small>{p.category} · ¥{formatMoney(p.priceCents)}</small>
            <button type="button" className="catalog-tool" onClick={()=>setCatalogEdit({kind:"note",item:{key:"custom:"+p.id,title:p.title,sourceNote:p.sourceNote}})}>货源备注</button>
            {p.sourceNote && <SourceNote note={p.sourceNote}/>}</div>
          <button type="button" className="goods-edit" onClick={()=>setEditor({item:p})}>编辑 / 上架</button>
        </article>)}
      </section>}
      <div className="goods-columns goods-line"><span>商品 / 交付方式</span><span>售价</span><span>销量</span><span><Warehouse size={14}/>本店库存</span><span><ShoppingCart size={14}/>成本与毛利 / 份</span></div>
      {groups.map((name,i)=>{
        const allRows=products.filter(p=>catalogGroup(p)===name);
        const rows=visible.filter(p=>catalogGroup(p)===name);
        const Icon=icons[i] ?? Package;
        return rows.length>0 && <section key={name}>
          <h3><Icon size={16}/>{name}<small>{rows.length} 款</small>
            {allRows.length>1 && <button className="catalog-tool" type="button"
              onClick={()=>setCatalogEdit({kind:"order",section:name,rows:allRows})}>商品排序</button>}</h3>
          {rows.map(p=>{
            const local=p.inventory;
            const quote=prices[p.key]?.find(q=>q.goodsNo===p.supplier);
            const state=quote ? stockState(quote) : "unknown";
            const online=p.fulfillment==="leadxus";
            const fallback=p.provisionalUnitCents;
            const missing=local?local.available-local.priced:0;
            const uniform=local?.available && local.priced===local.available && local.low===local.high ? local.low : null;
            const quoteCents=online && quote?.unitPrice!=null && state==="available" ? Math.round(quote.unitPrice*100):null;
            const cost=fallback ?? uniform ?? (local?.available ? null : quoteCents ?? (p.upstreamEnabled===false?null:p.lastCost?.cents));
            const source=fallback!=null ? (p.fixedCost?"手动成本":"暂定成本") : uniform!=null?"库存单价":quoteCents!=null?"上游报价":"最近实付";
            const sellingPrice=p.promotion?.priceCents ?? p.priceCents;
            const profit=cost!=null && sellingPrice!=null ? sellingPrice-cost : null;
            const editable=p.editable;
            const logo=Object.hasOwn(catalogIcons,p.category) ? catalogIcons[p.category] : undefined;
            const method=p.key==="vietnamPlus30"?"资格号需配充值卡 · 手动发货"
              :p.key==="muse310"?"账号需配充值卡 · 手动发货"
              :p.key==="museOld"?"支付宝自动核款后发老号库存 · 缺货转人工"
              :p.key===token30Key?"核款自动发卡 · 独立库存"
              :p.upstreamEnabled===false?(p.key==="museWarranty"?"仅用本店卡密":"本店库存 / 手动交付")
              :p.key==="museWarranty"?"本店库存优先":p.batches.some(b=>b.product.startsWith("owner:"))?"本店卡密优先"
              :p.key==="token:300亿 Token"?"30 次 CDK · 核款后询价":p.key==="geminiPro3m"?"库存优先 · 缺货采购"
              :online?"自动采购":p.fulfillment==="inventory"?"库存发货":p.fulfillment==="recharge"?"手工充值":"手动交付";
            return <article key={p.key} className="goods-line">
              <div className="goods-info"><div className="goods-logo">{logo?<Image src={logo} alt="" width={25} height={25}/>:<Icon size={22}/>}</div>
                <div><strong>{p.title}</strong>{(!p.saleState || p.saleState==="normal") && unavailable(p) && <span className="desk-short">暂无可用库存</span>}<small>{method}</small>
                  <button type="button" className="catalog-tool" onClick={()=>setCatalogEdit({kind:"note",item:p})}>
                    {p.sourceNote ? "编辑货源备注" : "＋ 货源备注"}
                  </button>
                  {p.sourceNote && <SourceNote note={p.sourceNote}/>}
                  <label className="goods-sale" data-state={p.saleState ?? "normal"}>
                    {savingSale===p.key ? "保存中…" : "销售状态"}
                    <select aria-label={p.title + " 销售状态"} disabled={!!savingSale} value={p.saleState ?? "normal"}
                      onChange={event=>void changeSale(p,event.target.value as SaleState)}>
                      <option value="normal">正常销售</option>
                      <option value="soldOut">已售罄</option>
                      <option value="paused">暂停销售</option>
                    </select>
                  </label>
                  {editable && <button type="button" className="goods-edit" onClick={()=>setEditor({item:editable})}>编辑 / 下架<ChevronRight size={14}/></button>}
                  {p.upstreamEnabled!=null && <button type="button" className="supply-switch" aria-pressed={p.upstreamEnabled} disabled={!!switching} onClick={()=>void toggleUpstream(p)}>
                    {switching===p.key?"切换中…":p.upstreamEnabled?"上游已开 · 关闭":"上游已关 · 开启"}
                  </button>}</div>
              </div>
              <div className="goods-money"><span>{sellingPrice!=null ? "¥"+formatMoney(sellingPrice):"—"}</span>
                {p.promotion?.priceCents && p.priceCents && <small>日常 ¥{formatMoney(p.priceCents)}</small>}<button className="edit-unit-price" type="button" onClick={()=>setEditingPrice(p)}>修改售价</button>
                <button className="edit-unit-price" type="button" onClick={()=>setPromoItem(p)}>{p.promotion ? "优惠中 · 编辑" : "限时优惠"}</button></div>
              <div className="goods-sales">{p.sales}</div>
              <div className="goods-stock">
                <button type="button" disabled={!p.batches.length} onClick={()=>open(p.title,p.batches)}>
                  <KeyRound size={15}/><b>{local?.available ?? 0} 份</b>查看卡密<ChevronRight size={15}/>
                </button>
                <div className="goods-entry-actions">
                  <button type="button" onClick={()=>setEntry({item:p,editing:false})}><PackagePlus size={14}/>卡密入库</button>
                  <button type="button" onClick={()=>setEntry({item:p,editing:true})}><BookOpen size={14}/>教程</button>
                </div>
                {p.batches.some(b=>b.expired) && <small className="goods-expired">教程过期 · {p.batches.filter(b=>b.expired).reduce((sum,b)=>sum+b.available,0)} 份暂停</small>}
              </div>
              <div className="goods-price">
                <b>{cost==null?"成本待补录":source+" ¥"+formatMoney(cost)}</b>
                <small className="goods-margin" data-loss={profit!=null && profit<0}>毛利 {profit==null?"待核实":"¥"+formatMoney(profit)}{profit!=null && !!sellingPrice && " · "+(100*profit/sellingPrice).toFixed(1)+"%"}</small>
                <button className="edit-unit-cost" type="button" onClick={()=>setEditingCost(p)}>修改成本</button>
                {online && <button type="button" title="查看货源" onClick={()=>inspect(p.key)}>
                  <b>{quote?.usd?"$"+quote.usd:busy?"询价中":"查看货源"}</b>
                  <span data-state={state}>{{missing:"上游缺货",available:"上游有货",disabled:"暂停采购",unknown:"待核实"}[state]}</span><ChevronRight size={14}/>
                </button>}
                {online && quote?.unitPrice!=null && quoteCents!==cost && <small>上游约 ¥{quote.unitPrice.toFixed(2)} / 份</small>}
                {missing>0 && <small>库存 {missing} 份未填进价</small>}
              </div>
            </article>;
          })}
        </section>;
      })}
      {!visible.length && (!extras.length || (filter && filter!=="stock")) && <p role="status">{products.length?"没有匹配的商品":busy?"正在读取商品…":"未读取到商品，请刷新重试"}</p>}
      {extras.length>0 && (!filter || filter==="stock") && <details className="goods-other" open={!!term}><summary>其他库存 · 未关联或已下架（{extras.length} 批）</summary>
        {extras.map(b=><button key={JSON.stringify([b.product,b.tradeNo])} onClick={()=>open("其他库存",[b])}>{b.product} · {b.tradeNo} · {b.available} 份　查看卡密</button>)}
      </details>}
      <footer>毛利按每份售价减成本计算，未扣佣金和其他费用。库存仅统计未分配卡密 · 上游报价每 30 秒更新{checked && " · "+date(checked)}</footer>
    </section>}
    <div hidden={tab!=="import"}><InventoryManager onChange={refresh}/><GeminiInventoryImport onChange={refresh}/></div>
    {tab==="manage" && <NavigationEditor/>}
    {tab==="rank" && <ProductOrderPanel products={products} groups={groups} refresh={refresh}/>}
    {editor && <ProductEditor item={editor.item} categories={groups} api={api} close={()=>setEditor(null)} onSaved={saved}/>}
    {promoItem && <PromotionEditor item={promoItem} close={()=>setPromoItem(null)} onSaved={()=>{setNotice("限时优惠已更新");setPromoItem(null);refresh();}}/>}
    {editingPrice && <PriceEditor item={editingPrice} onSaved={message=>{setNotice(message);setEditingPrice(null);refresh();}} close={()=>setEditingPrice(null)}/>}
    {editingCost && <CostEditor item={editingCost} onSaved={message=>{setNotice(message);setEditingCost(null);refresh();}} close={()=>setEditingCost(null)}/>}
    {entry && <ProductStockDialog item={entry.item} editing={entry.editing} api={api} refresh={refresh} close={()=>setEntry(null)}/>}
    {selection && <StockCards refresh={refresh} key={selection.index} batch={selection.batches[selection.index]} title={selection.title}
      batches={selection.batches} switchBatch={index=>select({...selection,index})} close={()=>select(null)}/>}
  </div>;
}


type StockBatch = { low:number|null; high:number|null; priced:number; expired:boolean; expiresOn:string|null; product:string; tradeNo:string; available:number };
type StockCard = { id: string; card: string };

function StockCards({ batch, title, batches, switchBatch, close, refresh }: {
  refresh: () => void;
  batch: StockBatch; title: string; batches: StockBatch[]; switchBatch: (index:number)=>void; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [cards, setCards] = useState<StockCard[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected,setSelected]=useState<Set<string>>(new Set());
  const [deleting,setDeleting]=useState(false);
  const [notice,setNotice]=useState("");
  async function remove(ids:string[]) {
    if (deleting || !ids.length || !window.confirm(`确认删除「${title}」的 ${ids.length} 份库存？\n本次仅删除选中的卡密，删除后无法撤销。`)) return;
    setDeleting(true);
    setNotice("");
    try {
      const result=await api("inventory-delete",{product:batch.product,tradeNo:batch.tradeNo,ids},45000);
      const removed=new Set(ids);
      setCards(previous=>previous?.filter(item=>!removed.has(item.id)) ?? null);
      setSelected(new Set());
      setNotice(`已删除 ${result.deleted} 份库存`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "删除结果未确认，请重新打开明细核对。");
    } finally { setDeleting(false); refresh(); }
  }
  const [feedback, setFeedback] = useState({ id: "", message: "" });
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    let active = true;
    void api("inventory-cards", { product: batch.product, tradeNo: batch.tradeNo })
      .then(({ items }: { items: StockCard[] }) => { if (active) setCards(items); })
      .catch(() => { if (active) setError("读取失败，请关闭后重试或重新登录。"); });
    return () => { active = false; panel.close(); };
  }, [batch]);
  async function copy({ id, card }: StockCard) {
    try {
      await navigator.clipboard.writeText(card);
      setFeedback({ id, message: "已复制" });
    } catch {
      setFeedback({ id, message: "请手动复制" });
    }
  }
  const term = query.trim().toLowerCase();
  const matches = cards?.map((item, index) => ({ ...item, number: index + 1 }))
    .filter(item => item.card.toLowerCase().includes(term));
  return <dialog className="wb-stock-dialog" ref={dialog} aria-labelledby="stock-title" onCancel={event=>{if(deleting) event.preventDefault();else close();}}>
    <header>
      <h3 id="stock-title">{title}</h3>
      <button type="button" disabled={deleting} aria-label="关闭卡密明细" onClick={close}><X size={20}/></button>
    </header>
    <div className="wb-stock-meta">采购单 {batches.length===1 ? batch.tradeNo || "未记录" :
      <select disabled={deleting} aria-label="切换采购批次" value={batches.indexOf(batch)} onChange={e=>switchBatch(Number(e.target.value))}>
        {batches.map((b,i)=><option key={i} value={i}>{b.expired && "已暂停 · "}{b.tradeNo} · {batch===b && cards?cards.length:b.available} 份</option>)}
      </select>} · {cards ? `${batch.expired?"教程已过期，暂停发货":"可用"} ${cards.length} 份` : "库存明细"}</div>
    {error ? <p role="alert">{error}</p> : !cards ? <p role="status">正在读取卡密…</p> : <>
      <label><Search size={16}/><input type="search" placeholder="搜索账号或卡密" aria-label="搜索账号或卡密"
        autoComplete="off" spellCheck={false} disabled={deleting} value={query} onChange={event=>{setQuery(event.target.value);setSelected(new Set());}}/>
        <span>{matches?.length} / {cards.length}</span>
      </label>
      <div className="stock-select">
        <button type="button" disabled={deleting || !matches?.length} onClick={()=>{
          setSelected(selected.size ? new Set() : new Set(matches?.slice(0,500).map(item=>item.id)));
        }}>{selected.size?"取消选择":matches && matches.length>500?"选择前 500 份":term?"全选搜索结果":"全选本批"}</button>
        <button type="button" className="stock-remove" disabled={deleting || !selected.size}
          onClick={()=>void remove([...selected])}>{deleting?"删除中…":`删除所选（${selected.size}）`}</button>
      </div>
      {notice && <span role="status">{notice}</span>}
      <ol>
        {matches?.map(item => <li key={item.id}>
          <input type="checkbox" checked={selected.has(item.id)} aria-label={`选择第 ${item.number} 份`}
            disabled={deleting || (selected.size>=500 && !selected.has(item.id))}
            onChange={event=>{
              const next=new Set(selected);
              if(event.target.checked) next.add(item.id); else next.delete(item.id);
              setSelected(next);
            }}/>
          <span>{item.number}</span><code>{item.card}</code>
          <div className="stock-row-actions">
            <button type="button" onClick={() => void copy(item)}><Copy size={14}/>
              {feedback.id === item.id ? feedback.message : "复制"}
            </button>
            <button type="button" disabled={deleting} className="stock-remove" aria-label={`删除第 ${item.number} 份`}
              onClick={()=>void remove([item.id])}><Trash2 size={14}/>删除</button>
          </div>
        </li>)}
      </ol>
      {!matches?.length && <p role="status">{cards.length ? "没有匹配的账号或卡密" : "该批次已无可用库存"}</p>}
    </>}
  </dialog>;
}

function InventoryManager({ onChange }: { onChange: () => void }) {
  const [price,setPrice]=useState("");
  const [tradeNo, setTradeNo] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!window.confirm("请确认此采购订单中的卡密全部尚未发给任何客户。确认后导入库存？")) return;
    setBusy(true); setMessage("");
    try { const result = await api("inventory-import", { tradeNo,unitCents:price?Math.round(Number(price)*100):null });setPrice(""); setMessage(`商品 ${result.goodsNo}：导入 ${result.added} 份，跳过 ${result.skipped} 份。${result.linked === false ? "该商品尚未关联店铺，库存暂不会自动发货。" : ""}`); setTradeNo(""); onChange(); }
    catch (e) { setMessage(e instanceof Error ? e.message : "导入失败"); } finally { setBusy(false); }
  }
  return <section className="wb-visitors">
    <div className="wb-visitor-heading"><div><h2><PackagePlus size={19}/> 采购单入库</h2>
      <p>输入 16688 采购单号，仅导入未交付的卡密。未关联的库存可在「在售商品」底部查看。</p></div></div>
    <form onSubmit={submit} style={{display:"flex",gap:8,flexWrap:"wrap"}}><input aria-label="16688 采购订单编号" value={tradeNo} onChange={e => setTradeNo(e.target.value)} placeholder="输入 16688 采购订单编号" maxLength={128} required/><input type="number" min="0" step="0.01" aria-label="每份成本" placeholder="每份成本（元）" value={price} onChange={e=>setPrice(e.target.value)}/><button className="wb-primary" disabled={busy}>{busy ? "导入中…" : "导入未使用的采购单"}</button></form>{message && <p role="status">{message}</p>}</section>;
}
function historyLabel(state:string) {
  switch(state) {
    case "not_sent": return "店主确认未发出 · 已允许重试";
    case "contact_sent": return "联系客户 · 已发送";
    case "contact_archive": return "联系客户 · 发件箱记录";
    case "contact_pending": return "联系客户 · 发送结果待核查";
    case "sent": return "发货邮件 · 已发送";
    case "confirmed": return "店主确认已交付";
    default: return "发货结果待核查";
  }
}

function DeliveryHistory({ order, onClose }: { order: AdminOrder; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<{ mailError?:string; history: { text: string; state: string; createdAt: number }[]; legacy: { card: string; instruction: string | null; state: string; tradeNo: string | null } | null } | null>(null), [error, setError] = useState("");
  useEffect(() => { ref.current?.showModal(); void api(`delivery-history?orderId=${encodeURIComponent(order.id)}`,undefined,25000).then(setData).catch(e => setError(e instanceof Error ? e.message : "读取失败")); }, [order.id]);
  return <dialog ref={ref} className="wb-dialog" onCancel={onClose}><button type="button" className="wb-close" aria-label="关闭" onClick={onClose}><X size={18}/></button><h2>发货内容 · 订单 {order.code}</h2><p>仅店主可查看，请妥善保管账号和卡密。</p>{error && <p role="alert">{error}</p>}{!data && !error && <p>正在读取…</p>}{data?.mailError && <p role="alert">{data.mailError}</p>}{data?.history.map((item, index) => <div key={index}><strong>{historyLabel(item.state)} · {date(item.createdAt)}</strong><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:360,overflow:"auto"}}>{item.text}</pre></div>)}{data && (data.legacy ? <><p>历史记录仅保存了货源卡密及说明，无法还原当时的完整邮件。</p><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{data.legacy.card}{"\n\n"}{data.legacy.instruction}</pre></> : !data.history.length && !data.mailError && <p>暂无发货或沟通邮件记录。</p>)}</dialog>;
}

type TimelineData = {email:string;orders:{id:string;code:string;title:string;status:string;createdAt:number}[];messages:{id:string;direction:string;subject:string;text:string;date:number;canReply:boolean;matchedOrder:string|null}[];mailError?:string};
function CustomerTimeline({order,onClose}:{order:AdminOrder;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null); const [data,setData]=useState<TimelineData|null>(null),[error,setError]=useState(""),[replyTo,setReplyTo]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  const load=useCallback(async()=>{try{setData(await api("customer-timeline",{id:order.id}));setError("");}catch(e){setError(e instanceof Error?e.message:"读取失败");}},[order.id]);
  useEffect(()=>{ref.current?.showModal();let active=true;void api("customer-timeline",{id:order.id}).then(value=>{if(active){setData(value);setError("");}}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:"读取失败");});return()=>{active=false;};},[order.id]);
  const replying = useRef(false);
  async function send(e:FormEvent) {
    e.preventDefault();
    if (!message.trim() || !replyTo || replying.current) return;
    replying.current=true; setBusy(true); setError(""); setNotice("");
    try {
      await sendCustomerReply(api, {id:order.id, messageId:replyTo, message:message.trim()});
      setMessage(""); setReplyTo(""); setNotice("回复已提交 Gmail，请刷新时间线确认。");
      await load();
    } catch (cause) {
      setError((cause instanceof Error ? cause.message : "回复结果未确认") + "。请先核查 Gmail 发件箱，确认未发送后再重试。");
    } finally { replying.current=false; setBusy(false); }
  }
  const entries=[...(data?.orders||[]).map(item=>({kind:"order" as const,time:item.createdAt,item})),...(data?.messages||[]).map(item=>({kind:"mail" as const,time:item.date,item}))].sort((a,b)=>a.time-b.time);
  return <dialog ref={ref} className="wb-dialog wb-mail-dialog" onCancel={e=>{if(busy)e.preventDefault();else onClose();}}><button type="button" className="wb-close" aria-label="关闭" disabled={busy} onClick={onClose}><X size={18}/></button><h2>客户邮件与订单</h2><p>{data?.email || "正在读取…"}</p><p>按同一邮箱展示订单与邮件；未标注订单的邮件需人工确认归属。</p>{data?.mailError&&<p role="alert" className="wb-error">{data.mailError}</p>}{error&&<p role="alert" className="wb-error">{error}</p>}{notice&&<p role="status">{notice}</p>}<div style={{maxHeight:"48vh",overflow:"auto"}}>{entries.map(entry=>entry.kind==="order"?<article key={`o-${entry.item.id}`} style={{padding:"12px",margin:"8px 0",background:"#eef3fa",borderRadius:8}}><strong>订单 {entry.item.code} · {entry.item.title}</strong><p>{date(entry.time)} · {labels[entry.item.status]||entry.item.status}</p></article>:<article key={`m-${entry.item.id}`} style={{padding:"12px",margin:"8px 0",border:"1px solid #e2e8f0",borderRadius:8}}><strong>{entry.item.direction==="received"?"收到":"已发送（不代表送达）"} · {date(entry.time)}</strong><p>{entry.item.subject} · {entry.item.matchedOrder?`疑似订单 ${entry.item.matchedOrder}`:"同邮箱，订单待确认"}</p><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontFamily:"inherit"}}>{entry.item.text}</pre>{entry.item.canReply&&<button type="button" className="wb-action" disabled={busy} onClick={()=>{setReplyTo(entry.item.id);setMessage("");}}>回复此邮件</button>}</article>)}</div>{data&&!entries.length&&<p>暂无关联订单或邮件。</p>}{replyTo&&<form onSubmit={send}><label>回复内容<textarea disabled={busy} rows={5} maxLength={3000} required value={message} onChange={e=>setMessage(e.target.value)}/></label><button className="wb-primary" disabled={busy||!message.trim()}>{busy?"发送中…":"发送回复"}</button><button type="button" disabled={busy} onClick={()=>setReplyTo("")}>取消</button></form>}</dialog>;
}

function GeminiInventoryImport({ onChange }: { onChange: () => void }) {
  const [price,setPrice]=useState("");
  const [cards, setCards] = useState("");
  const [redeemUrl, setRedeemUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await api("gemini-inventory", { cards, redeemUrl,unitCents:price?Math.round(Number(price)*100):null });setPrice("");
      setCards("");
      setMessage("已入库 " + result.added + " 份，跳过 " + result.skipped + " 份。");
      onChange();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "卡密导入失败，请重试。");
    } finally {
      setBusy(false);
    }
  }

  return <section className="wb-visitors">
    <div className="wb-visitor-heading"><h2><Sparkles size={19}/> Gemini Pro 3 个月卡密</h2></div>
    <details className="wb-inventory-details">
      <summary>导入卡密库存</summary>
      <form className="wb-gemini-stock-form" onSubmit={submit}>
        <label>每份成本（元）<input type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label>
        <label>兑换地址<input type="url" placeholder="https://" maxLength={500} value={redeemUrl} onChange={event => setRedeemUrl(event.target.value)} required /></label>
        <label>兑换码<textarea rows={4} maxLength={20000} placeholder="每行一张未使用的兑换码，最多 50 张" value={cards} onChange={event => setCards(event.target.value)} required /></label>
        <button type="submit" className="wb-primary" disabled={busy}>{busy ? "正在入库…" : "导入卡密"}</button>
        {message && <p role="status">{message}</p>}
      </form>
    </details>
  </section>;
}
