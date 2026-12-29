"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { preload } from "react-dom";
import Image from "next/image";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, CircleCheck, Clock3, Copy, Download, RefreshCw, ShoppingBag, X } from "lucide-react";
import { SupportContact, SupportGroup, type Contact } from "./SupportContact";
import { formatMoney, orderHandlingTime, supportQQ, type OrderDetails } from "./catalog";
import { lookupStoreOrder, reportStorePayment } from "./store-api";

export type VibePayOrderInfo = {
  outProductId: string;
  decision: string;
  purchaseUrl?: string;
  purchaseQrCode?: string;
  checkedAt: number;
  checkFailed?: boolean;
  confirmedAt?: number | null;
};

export type StoreOrder = OrderDetails & {
  christmasGift?: boolean;
  partnerGift?: boolean;
  support?:Contact;
  id: string; token: string; code: string; createdAt: number; quantity?: number;
  method: "alipay" | "wechat"; expiresAt: number; status: OrderStatus;
  reportedAt?: number | null; qrImageUrl?: string; planId?: string;
  stockIssue?: boolean;
  vibePay?: VibePayOrderInfo;
  deliveryText?: string;
  delivery?: { email: string; password: string; codeUrl: string } | { method: "email"; sentAt: number } | { method: "manual"; confirmedAt: number };
};
export const customerOrderStatus = {
  pending: "待付款",
  reported: "等待收款确认",
  processing: "系统已确认收款",
  complete: "订单已完成",
  expired: "订单已超时",
  cancelled: "订单已取消",
} satisfies Record<OrderStatus, string>;

export type OrderStatus = "pending" | "reported" | "processing" | "complete" | "expired" | "cancelled";
export function orderLink(order: Pick<StoreOrder, "id" | "token">) {
  return `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/#order=${encodeURIComponent(order.id)}&token=${encodeURIComponent(order.token)}`;
}
const subscribeNoop = () => () => {};
function getIsMobileDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/Windows NT|CrOS|X11/i.test(ua) && !/Android/i.test(ua)) return false;
  return /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isWeChatBrowser() {
  if (typeof navigator === "undefined") return false;
  return /MicroMessenger/i.test(navigator.userAgent);
}
function AlipayBrandMark({ size = 20 }: { size?: number }) {
  return <svg className="muse-alipay-svg" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="7" fill="#1677ff"/>
    <text x="16" y="22.5" textAnchor="middle" fill="#fff" fontSize="19" fontWeight="700" fontFamily="PingFang SC, Microsoft YaHei, sans-serif">支</text>
  </svg>;
}
async function generateAlipayBrandedQr(content: string): Promise<string> {
  const size = 280;
  const {default:QRCode}=await import("qrcode");
  const raw = await QRCode.toDataURL(content, { width: size, margin: 2, errorCorrectionLevel: "H" });
  if (typeof document === "undefined") return raw;
  const img = new window.Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("qr_img_load_failed"));
    img.src = raw;
  });
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return raw;
  ctx.drawImage(img, 0, 0, size, size);
  const box = 62;
  const x = (size - box) / 2;
  const y = (size - box) / 2;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(x - 5, y - 5, box + 10, box + 10, 14);
  ctx.fill();
  ctx.fillStyle = "#1677ff";
  ctx.beginPath();
  ctx.roundRect(x, y, box, box, 11);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 38px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("支", size / 2, size / 2 + 2);
  return canvas.toDataURL("image/png");
}

export function PurchaseNotice({ support, onBack, onClose, onContinue, terms, title, paymentQrUrl, vibePayDirect = false, busy = false, error = "" }: {
  onBack: () => void; onClose: () => void; onContinue: () => void; terms: ReadonlyArray<{ title: string; body: string }>;
  support?:Contact; title: string; paymentQrUrl: string; vibePayDirect?: boolean; busy?: boolean; error?: string;
}) {
  const payment = vibePayDirect
      ? { title: "支付宝自动核款", body: "使用支付宝完成付款后，系统将自动确认收款。" }
      : { title: "按实付金额付款", body: "为区分订单，每单在商品合计上加 0～9 分。请先核对最终金额再扫码，无需备注。" };
  if (!vibePayDirect) preload(paymentQrUrl, { as: "image" });
  useEffect(()=>{ if (vibePayDirect) void import("qrcode").catch(()=>{}); },[vibePayDirect]);
  const [accepted, setAccepted] = useState(false);
  return <div className="muse-notice muse-step">
    <header className="muse-checkout-heading">
      <button className="muse-back" type="button" disabled={busy} onClick={onBack}><ArrowLeft size={15}/> 返回修改</button>
      <button className="muse-dialog-x" type="button" aria-label="关闭下单窗口" onClick={onClose}><X size={18}/></button>
      <h1 id="muse-checkout-title">购买须知</h1><p className="muse-subtitle">{title}</p>
    </header>
    <div className="muse-checkout-viewport" role="region" aria-labelledby="muse-checkout-title" tabIndex={0}>
      <ul className="muse-terms-list"><li><strong>{payment.title}</strong><p>{payment.body}</p></li>{terms.map(item => <li key={item.title}><strong>{item.title}</strong><p>{item.body}</p></li>)}</ul>
      {support && <SupportContact contact={support}/>}
      <div className="muse-notice-agreement muse-agreement"><label><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)}/><span className="muse-checkbox-art">{accepted && <Check size={11}/>}</span><span>我已阅读并同意以上购买须知</span></label></div>
      {error && <p className="muse-error" role="alert">{error}</p>}
      <button className="muse-primary muse-notice-continue" type="button" aria-busy={busy} disabled={busy || !accepted} onClick={onContinue}>{busy ? "正在创建订单…" : <>继续下单 <ArrowRight size={16}/></>}</button>
    </div>
  </div>;
}
export function orderDeliveryText(order: StoreOrder): string {
  if (order.deliveryText) return order.deliveryText;
  if (order.delivery && "email" in order.delivery) {
    return `账号邮箱：${order.delivery.email}\n密码：${order.delivery.password}\n接码链接：${order.delivery.codeUrl}`;
  }
  return "";
}

function completion(order: StoreOrder, useOrderId = false) {
  if (order.product === "partner" && order.planId?.startsWith("api-"))
    return {title:"API 合伙人已开通",message:order.title+"。请凭订单码联系店主完成 API 对接，客服 QQ "+supportQQ+"。"};
  if (order.product === "partner") return { title:"合伙人已开通", message:order.title+"。请查收激活邮件，也可用下单邮箱和验证码登录合伙人工作台。" };
  const method = order.delivery && "method" in order.delivery ? order.delivery.method : null;
  if (order.product === "muse-token" && method !== "email")
    return { title: "充值成功", message: "请登录你的账号查看余额。" };
  if (orderDeliveryText(order))
    return { title: "发货成功", message: "卡密已同步发至下单邮箱，也可在下方一键复制。" };
  return { title: "发货成功", message: method === "email"
    ? "交付邮件已发至下单邮箱，请检查收件箱和垃圾邮件。"
    : `订单已完成交付。如需帮助，请凭${useOrderId ? "订单号" : "订单码"}联系售后。` };
}

const paidMessage = "您已付款，请等待系统处理订单。";
const shownNotices = new Set<string>();

function PaidProcessingIcon({ size = 24 }: { size?: number }) {
  return <svg className="muse-paid-processing" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" opacity=".2"/>
    <circle className="muse-paid-ring" cx="12" cy="12" r="10"/>
    <path d="m8 12 2.75 2.75L16 9.5"/>
  </svg>;
}

export function DeliveryContents({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [copyNote, setCopyNote] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setCopyNote("已复制全部发货内容");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
      setCopyNote("请选中上方内容后复制");
    }
  }
  return <section className="muse-delivery-contents" aria-label="发货内容">
    <pre>{text}</pre>
    <button type="button" className="muse-primary muse-copy-delivery" onClick={() => void copy()}>
      {copied ? <Check size={15}/> : <Copy size={15}/>}
      <span>{copied ? "已复制" : "一键复制发货内容"}</span>
    </button>
    {copyNote && <small role="status">{copyNote}</small>}
  </section>;
}

export function DeliveryNotice({ code, refLabel, title, message, children, summaryOnly = false, paymentId }: {
  code: string; refLabel?: string; title: string; message: string; children?: ReactNode; summaryOnly?: boolean; paymentId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    const key = paymentId ? "muse-paid:" + paymentId
      : (summaryOnly ? "muse-delivered:" : "muse-delivered-contents:") + code;
    function show() {
      if (!node?.isConnected || document.hidden || node.open || shownNotices.has(key)) return;
      try { if (localStorage.getItem(key)) return; } catch { /* Private browsing */ }
      node.showModal();
      shownNotices.add(key);
      try { localStorage.setItem(key, "1"); } catch { /* In-memory fallback */ }
    }
    // Open after the parent checkout dialog enters the top layer.
    const frame = requestAnimationFrame(show);
    document.addEventListener("visibilitychange", show);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", show);
    };
  }, [code, summaryOnly, paymentId]);
  return <dialog ref={ref} className="muse-dialog muse-delivery-notice" aria-label={title}
    onCancel={event => event.stopPropagation()}>
    {paymentId ? <PaidProcessingIcon size={46}/> : <CircleCheck size={46} aria-hidden="true"/>}
    <h2>{title}</h2>
    <small>{refLabel ?? `订单码 ${code}`}</small>
    <p>{message}</p>
    {children}
    <div className="muse-group-row"><strong>售后</strong><SupportGroup /></div>
    <button type="button" className="muse-report-button" onClick={() => ref.current?.close()}>我知道了</button>
  </dialog>;
}

export function OrderPayment({ order, returnedFromAlipay = false, autoLaunchVibePay = false, onBack, onNotify, onOrderUpdate }: {
  order: StoreOrder; returnedFromAlipay?: boolean; autoLaunchVibePay?: boolean; onBack: () => void; onNotify: (message: string) => void; onOrderUpdate: (order: StoreOrder) => void;
}) {
  const isMobile = useSyncExternalStore(subscribeNoop, getIsMobileDevice, () => false);
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((order.expiresAt - Date.now()) / 1000)));
  const [refreshing, setRefreshing] = useState(false), [paymentError, setPaymentError] = useState("");
  const [qrOpen, setQrOpen] = useState(false), [reporting, setReporting] = useState(false);
  const [qrLoad, setQrLoad] = useState<{ src: string; status: "ready" | "error" } | null>(null);
  const [qrRetry, setQrRetry] = useState(0);
  const [vibeQr, setVibeQr] = useState<{ source: string; dataUrl: string } | null>(null);
  const [directQrFailed, setDirectQrFailed] = useState<string>("");
  const inFlight = useRef(false), qrDialog = useRef<HTMLDialogElement>(null), autoLaunchedRef = useRef(false);
  const isVibePay = Boolean(order.vibePay && (order.vibePay.purchaseUrl || order.vibePay.purchaseQrCode));
  const rawDirectQr = order.vibePay?.purchaseQrCode && /^https:\/\/mobilecodec\.alipay\.com\//.test(order.vibePay.purchaseQrCode)
    ? order.vibePay.purchaseQrCode
    : "";
  const directVibeQrImg = rawDirectQr && directQrFailed !== rawDirectQr ? rawDirectQr : "";
  const vibeQrSource = directVibeQrImg ? "" : (order.vibePay?.purchaseUrl || (rawDirectQr ? "" : order.vibePay?.purchaseQrCode) || "");
  const mobileCashier = isMobile && !isWeChatBrowser() && Boolean(order.vibePay?.purchaseUrl);
  const vibeQrImageSrc = directVibeQrImg || (isVibePay && vibeQr?.source === vibeQrSource ? vibeQr.dataUrl : "");
  const label = order.method === "wechat" ? "微信" : "支付宝", total = formatMoney(order.amountCents + order.feeCents);
  const quantity = order.quantity ?? 1;
  const expired = (order.status === "expired" || order.status === "cancelled") || (order.status === "pending" && remaining === 0);
  const retiredBasic = order.product === "partner" && order.planId === "partner-basic" && order.status === "pending" && !expired;
  const canPay = order.status === "pending" && !expired && !retiredBasic;
  const [showCashier, setShowCashier] = useState(false);
  const [resumedCashier, setResumedCashier] = useState(false);
  const confirmingReturn = (returnedFromAlipay || resumedCashier) && isVibePay && canPay && !showCashier;
  const paid = Boolean(order.vibePay) && order.status === "processing";
  const giftReview = order.partnerGift && paid && order.stockIssue;
  const awaitingAlipay = isVibePay && (canPay || expired);
  const showReview = awaitingAlipay && (expired || paymentError || order.vibePay?.checkFailed || order.expiresAt - remaining * 1000 - order.createdAt >= 60000);
  const [loadedDirectQr, setLoadedDirectQr] = useState("");
  useEffect(() => {
    if (!canPay || !directVibeQrImg || directVibeQrImg === loadedDirectQr) return;
    const timer = window.setTimeout(() => setDirectQrFailed(directVibeQrImg), 6500);
    return () => window.clearTimeout(timer);
  }, [directVibeQrImg, loadedDirectQr, canPay]);
  const qrUrl = isVibePay ? vibeQrImageSrc : order.qrImageUrl;
  const qrSrc = isVibePay ? vibeQrImageSrc : (qrUrl && qrRetry ? `${qrUrl}${qrUrl.includes("?") ? "&" : "?"}retry=${qrRetry}` : qrUrl);
  const qrStatus = isVibePay ? (vibeQrImageSrc ? "ready" : undefined) : (qrLoad?.src === qrSrc ? qrLoad?.status : undefined);
  if (!isVibePay && canPay && qrSrc) preload(qrSrc, { as: "image" });
  const countdown = `${Math.floor(remaining / 60).toString().padStart(2, "0")}:${(remaining % 60).toString().padStart(2, "0")}`;
  useEffect(() => {
    if (!canPay || !isVibePay || !vibeQrSource) return;
    let cancelled = false;
    void generateAlipayBrandedQr(vibeQrSource)
      .catch(async () => (await import("qrcode")).default.toDataURL(vibeQrSource, {width:320, margin:4}))
      .then(dataUrl => {
        if (!cancelled) setVibeQr({source:vibeQrSource, dataUrl});
      }).catch(() => {
        if (!cancelled) setVibeQr({source:vibeQrSource, dataUrl:""});
      });
    return () => { cancelled = true; };
  }, [canPay, isVibePay, vibeQrSource]);
  useEffect(() => {
    if (!autoLaunchVibePay || !isVibePay || !canPay || !isMobile || isWeChatBrowser() || !order.vibePay?.purchaseUrl) return;
    if (autoLaunchedRef.current) return;
    autoLaunchedRef.current = true;
    window.location.assign(order.vibePay.purchaseUrl);
  }, [autoLaunchVibePay, isVibePay, canPay, isMobile, order.vibePay?.purchaseUrl]);
  useEffect(() => { const timer = window.setInterval(() => setRemaining(Math.max(0, Math.ceil((order.expiresAt - Date.now()) / 1000))), 1000); return () => window.clearInterval(timer); }, [order.expiresAt]);
  useEffect(() => { if (qrOpen && canPay) qrDialog.current?.showModal(); else qrDialog.current?.close(); }, [qrOpen, canPay]);
  useEffect(() => {
    if (isVibePay || (!qrOpen && !order.christmasGift) || !canPay || !qrSrc || qrStatus) return;
    const timer = window.setTimeout(() => setQrLoad({ src: qrSrc, status: "error" }), 12000);
    return () => window.clearTimeout(timer);
  }, [isVibePay, canPay, qrOpen, order.christmasGift, qrSrc, qrStatus]);
  const refresh = useCallback(async (forceVerify = false, silent = false) => {
    if (inFlight.current || reporting) return;
    inFlight.current = true;
    if (!silent) setRefreshing(true);
    try {
      const updated = await lookupStoreOrder(order.id, order.token, forceVerify);
      const merged = order.vibePay && updated.vibePay
        ? {
            ...updated,
            vibePay: {
              ...updated.vibePay,
              purchaseUrl: order.vibePay.purchaseUrl ?? updated.vibePay.purchaseUrl,
              purchaseQrCode: order.vibePay.purchaseQrCode ?? updated.vibePay.purchaseQrCode,
            },
          }
        : updated;
      onOrderUpdate(merged);
      if (updated.vibePay?.checkFailed) {
        setPaymentError("支付宝暂时无法返回核款结果，系统会自动重试。已扣款请勿重复支付。");
        return;
      }
      setPaymentError("");
      if (forceVerify && isVibePay) {
        if (merged.status === "processing" || merged.status === "complete") {
          setQrOpen(false);
        } else {
          setPaymentError("暂未收到支付宝确认。已扣款请勿重复支付，可提交到账核查。");
        }
      }
    }
    catch (e) { if (!silent || isVibePay) setPaymentError(e instanceof Error ? e.message : "查询失败，请稍后重试"); }
    finally { inFlight.current = false; if (!silent) setRefreshing(false); }
  }, [order.id, order.token, order.vibePay, isVibePay, onOrderUpdate, reporting]);
  useEffect(() => {
    if (order.status === "complete") return;
    const waiting = order.status === "reported" || order.status === "processing" || (isVibePay && order.status === "pending");
    const period = order.partnerGift && order.status === "processing" && !order.stockIssue && !order.vibePay?.checkFailed && !paymentError
      ? 550 : isVibePay && order.status === "pending" ? 4000 : waiting ? 3000 : 15000;
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(false, true); }, period);
    const visible = () => {
      if (document.hidden) return;
      const verify = isVibePay && order.status === "pending";
      if (verify && autoLaunchedRef.current) {
        setResumedCashier(true);
        setShowCashier(false);
      }
      void refresh(verify, true);
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", visible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", visible);
    };
  }, [refresh, order.status, order.partnerGift, order.stockIssue, order.vibePay?.checkFailed, paymentError, isVibePay]);
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); onNotify("已复制"); }
    catch { onNotify("复制失败，请尝试手动复制"); }
  }
  async function report() {
    if (reporting) return; setReporting(true);
    try { onOrderUpdate(await reportStorePayment(order.id, order.token, isVibePay)); setQrOpen(false); setPaymentError(""); onNotify("付款信息已提交，请勿重复付款"); }
    catch (e) { setPaymentError(e instanceof Error ? e.message : "提交失败，请重试"); }
    finally { setReporting(false); }
  }
  function download() {
    const text = ["Muse 商店订单凭据", `订单链接：${orderLink(order)}`, ...(isVibePay ? [] : [`订单码：${order.code}`]), `订单号：${order.id}`, `商品：${order.title}`, `数量：${quantity} 份`, `金额：¥${total}`, order.inviteCode ? `邀请码：${order.inviteCode}` : `邮箱：${order.email}`, ...(order.support ? [order.support.wechat && "售后微信 "+order.support.wechat,order.support.qq && "售后 QQ "+order.support.qq,order.support.qrKey && "微信二维码 https://musetoken.store/api/support-qr?key="+order.support.qrKey].filter(Boolean) : [`支持 QQ：${supportQQ}`]), "订单链接包含查询口令，请勿公开。"].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = isVibePay ? `订单-${order.id}.txt` : `订单-${order.code}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const vibeQrCard = vibeQrImageSrc ? <div className="muse-vibepay-qr">
    <div className="muse-vibepay-qr-head">
      <AlipayBrandMark size={22}/>
      <span>支付宝扫码付款</span>
    </div>
    <Image unoptimized loading="eager" className="muse-collection-image" src={vibeQrImageSrc} width={220} height={220} alt="支付宝付款码"
      onLoad={() => { if (directVibeQrImg) setLoadedDirectQr(directVibeQrImg); }}
      onError={() => { if (directVibeQrImg) setDirectQrFailed(directVibeQrImg); }}/>
    <p>{isMobile ? "若未自动拉起支付宝，可长按或截图用支付宝扫一扫" : "请使用手机支付宝扫一扫完成付款，付完自动确认"}</p>
  </div> : null;
  const collectionCode = canPay && !isVibePay && (qrOpen || order.christmasGift) ? <>
      {qrSrc && <>
        {qrStatus !== "ready" && <p role="status">{qrStatus === "error" ? "收款码加载失败，请重试。" : "正在加载收款码…"}</p>}
        {qrStatus === "error" && <div className="muse-order-tools"><button type="button" onClick={() => setQrRetry(Date.now())}><RefreshCw size={14}/>重新加载收款码</button></div>}
        {qrStatus !== "error" && <Image key={qrSrc} unoptimized loading="eager" className="muse-collection-image" src={qrSrc} width={280} height={280} alt={`${label}收款码`}
          onLoad={() => setQrLoad({ src: qrSrc, status: "ready" })} onError={() => setQrLoad({ src: qrSrc, status: "error" })}/>}
      </>}
      {!order.christmasGift && <p>请在{label}输入 <strong>¥{total}</strong>，不要抹零，无需备注。</p>}
      <p>同一部手机可长按保存收款码，再使用{label}扫一扫从相册识别。</p>
      {qrUrl && qrStatus === "ready" && <a className="muse-save-qr" href={qrSrc} download={`${label}收款码.png`}>保存收款码</a>}
      <button className="muse-primary" type="button" disabled={reporting} onClick={() => void report()}>{reporting ? "提交中…" : "我已付款，提交确认"}</button>
      {!order.christmasGift && paymentError && <p className="muse-error" role="alert">{paymentError}</p>}
      <small>请在付款成功后点击。到账确认后，订单状态会更新。</small>
  </> : null;
  const resolvedDeliveryText = orderDeliveryText(order);
  return <div className="muse-order-stage muse-step">
    <header className="muse-checkout-heading">
      <button className="muse-back" type="button" onClick={onBack}><ArrowLeft size={15}/> 返回商品</button>
      <button className="muse-dialog-x" type="button" aria-label="关闭付款窗口" onClick={onBack}><X size={18}/></button>
      <div className="muse-payment-summary"><h1 id="muse-checkout-title">{retiredBasic ? "标准合伙人现已免费" : order.partnerGift && order.status === "complete" ? "标准合伙人已开通" : giftReview ? "已收款，待核查" : confirmingReturn ? "正在确认付款" : canPay ? "支付订单" : paid ? "已付款，处理中" : customerOrderStatus[order.status === "pending" ? "expired" : order.status]}</h1><p>{order.title}{quantity > 1 && ` × ${quantity} 份`}</p>{!retiredBasic && <div className="muse-payment-amount"><span>¥</span><strong>{total}</strong></div>}</div>
    </header>
    <div className="muse-checkout-viewport" role="region" aria-labelledby="muse-checkout-title" tabIndex={0}>
      {canPay && order.christmasGift && <div className="muse-remark-box">
        <strong>付款备注请填订单码 {order.code}</strong>
        <p>请支付 ¥{total}，超时后请勿付款。</p>
        <button className="history-action" type="button" onClick={() => void copy(order.code)}>复制订单码</button>
      </div>}
      {canPay && !isVibePay && !order.christmasGift && <div className="muse-remark-box">
        <strong>商品合计 ¥{formatMoney(order.amountCents)} + 订单尾数 ¥{formatMoney(order.feeCents)}</strong>
        <p>请准确支付 ¥{total}，包括小数部分，无需备注。超时后请勿付款。</p>
      </div>}
      {confirmingReturn && <div className="muse-remark-box" role="status">
        <p>正在向支付宝确认付款结果。已扣款请勿重复支付。</p>
        <button type="button" className="history-action" onClick={() => setShowCashier(true)}>尚未付款，查看付款方式</button>
      </div>}
      {canPay && !confirmingReturn && (isVibePay ? (mobileCashier ? <>
        {order.vibePay?.purchaseUrl && <a
          className="muse-primary muse-alipay-cta"
          href={order.vibePay.purchaseUrl}
          {...(order.vibePay.purchaseUrl.startsWith("alipays://") ? {} : { target: "_blank", rel: "noopener noreferrer" })}
        >
          <AlipayBrandMark size={20}/>
          <span>打开支付宝付款</span>
          <ArrowUpRight size={16}/>
        </a>}
        <p className="muse-vibepay-tip">付款后如未自动返回，请点支付宝的「返回商家」或切回本页。</p>

        <p className="muse-payment-countdown" data-tone={remaining <= 60 ? "urgent" : remaining <= 180 ? "warning" : undefined}><Clock3 size={15}/> 请在 <strong>{countdown}</strong> 内付款</p>
        {vibeQrCard && <details className="muse-vibepay-fallback"><summary>无法跳转？展开支付宝付款码</summary>{vibeQrCard}</details>}
      </> : <>
        {vibeQrCard ?? <p className="muse-vibepay-tip" role="status">{!vibeQrSource || vibeQr?.source === vibeQrSource
          ? "付款码加载失败，请刷新本单重试。已扣款请勿重复支付。" : "正在生成支付宝付款码…"}</p>}

        <p className="muse-payment-countdown" data-tone={remaining <= 60 ? "urgent" : remaining <= 180 ? "warning" : undefined}><Clock3 size={15}/> 请在 <strong>{countdown}</strong> 内付款</p>
      </>) : order.christmasGift ? <div className="noel-collection">
        <p className="muse-payment-countdown"><Clock3 size={15}/> 请在 <strong>{countdown}</strong> 内用{label}扫码</p>
        {collectionCode}
      </div> : <><button className="muse-primary" type="button" onClick={() => setQrOpen(true)}>打开{label}收款码 <ArrowRight size={16}/></button><p className="muse-payment-countdown" data-tone={remaining <= 60 ? "urgent" : remaining <= 180 ? "warning" : undefined}><Clock3 size={15}/> 请在 <strong>{countdown}</strong> 内付款</p></>)}
      {retiredBasic && <div className="muse-order-tools">
        <button type="button" disabled={refreshing} onClick={() => void refresh(true)}><RefreshCw size={14}/>{refreshing ? "查询中…" : "我已付款，查询结果"}</button>
      </div>}
      {(retiredBasic || order.partnerGift || order.christmasGift) && paymentError && <p className="muse-error" role="alert">{paymentError}</p>}
      {Boolean(showReview) && <div className="muse-vibepay-auto-status">
        <button type="button" className="history-action" disabled={reporting} onClick={() => void report()}>
          {reporting ? "正在提交…" : "已扣款仍未确认？提交到账核查"}
        </button>
      </div>}
      {!canPay && <div className="muse-status-message" role="status">
        {retiredBasic ? <><Clock3/><p>无需继续付款。已扣款请查询支付结果，未付款的旧订单到期后可免费开通。</p></>
          : order.status === "reported" ? <><Clock3/><p>付款信息已提交，请勿重复付款。{orderHandlingTime}。</p></>
          : giftReview ? <><Clock3/><p>已收款，开通需要店主核查。请保留订单号联系售后，切勿重复支付。</p></>
          : order.product === "partner" && paid ? <><PaidProcessingIcon/><p>已收款，正在开通合伙人。请勿重复付款，若长时间未开通请联系店主。</p></>
          : paid ? <><PaidProcessingIcon/><p>{paidMessage}发货后请在此查看卡密，并留意下单邮箱。</p></>
          : order.status === "processing" ? <><RefreshCw className="muse-spin"/><p>{order.stockIssue ? "订单处理中，请留意发货通知，或联系售后查询进度。" : "正在处理中，预计 10 分钟内完成交付。发货后卡密将自动弹出并同步发送至邮箱。"}</p></>
          : order.status === "complete" ? <><CircleCheck/><p>{completion(order, isVibePay).message}</p></>
          : <><Clock3/><p>{isVibePay ? "付款窗口已关闭。已扣款请提交到账核查，切勿重复付款。" : "若已付款，请提交付款信息并联系售后核查，请勿重复付款。尚未付款可重新下单。"}</p></>}
      </div>}
      {order.support ? <SupportContact contact={order.support}/> : (order.status === "reported" || order.status === "processing") && <div className="muse-token-notice">
        <strong>联系售后</strong>
        <p>QQ <b>{supportQQ}</b>。加好友时请备注{isVibePay ? <>订单号 <b>{order.id}</b></> : <>订单码 <b>{order.code}</b></>}，方便查询。</p>
        <div className="muse-order-tools"><button type="button" onClick={() => void copy(supportQQ)}><Copy size={15}/>复制售后 QQ 号</button></div>
      </div>}
      {order.product === "partner" && !order.planId?.startsWith("api-") && order.status === "complete" && <a className="muse-report-button" href="/agent/">登录合伙人工作台 →</a>}
      {order.status === "complete" && order.deliveryText && <DeliveryContents text={order.deliveryText}/>}
      {order.status === "complete" && !order.deliveryText && order.delivery && "email" in order.delivery && <div className="muse-delivery-fields">{[["账号邮箱", order.delivery.email], ["密码", order.delivery.password], ["接码链接", order.delivery.codeUrl]].map(([name, value]) => <div key={name}><span>{name}</span><div><code>{value}</code><button type="button" aria-label={`复制${name}`} onClick={() => void copy(value)}><Copy size={14}/></button></div></div>)}</div>}
      <dl className="muse-payment-details">{!isVibePay && <div><dt>4 位订单码</dt><dd><b>{order.code}</b></dd></div>}<div><dt>订单号</dt><dd>{order.id}</dd></div><div><dt>{order.inviteCode ? "账号邀请码" : "收件邮箱"}</dt><dd>{order.inviteCode || order.email}</dd></div><div><dt>支付方式</dt><dd>{label}</dd></div>{quantity > 1 && <div><dt>购买数量</dt><dd>{quantity} 份</dd></div>}<div><dt>金额</dt><dd>¥{total}</dd></div></dl>
      <div className="muse-order-actions"><button type="button" onClick={() => void copy(orderLink(order))}><Copy size={15}/>复制订单链接</button><button type="button" onClick={download}><Download size={15}/>保存订单凭据</button></div>
      <div className="muse-order-tools"><button type="button" onClick={() => void copy(order.id)}><Copy size={15}/>复制订单编号（单独可查）</button></div>
      {!(order.partnerGift && (canPay || order.status === "complete")) && <div className="muse-order-tools"><button type="button" disabled={refreshing} onClick={() => void refresh(isVibePay)}><RefreshCw size={14}/>{refreshing ? "查询中…" : isVibePay ? "核验支付宝收款状态" : "刷新订单状态"}</button></div>}
      {!retiredBasic && !order.partnerGift && !order.christmasGift && paymentError && <p className="muse-error" role="alert">{paymentError}</p>}
      {expired && <><button className="muse-primary" type="button" onClick={onBack}>重新下单</button>{!isVibePay && <button className="muse-report-button" type="button" disabled={reporting} onClick={() => void report()}>我已付款，提交核查</button>}</>}
      <p className="muse-order-footnote">订单链接可查看交付资料，请妥善保管，勿转发。{order.support ? `联系售后时请提供${isVibePay ? "订单号" : "订单码"}。` : "遇到问题联系 QQ："+supportQQ+"。"}</p>
    </div>
    {paid && !order.partnerGift && <DeliveryNotice paymentId={order.id} code={order.code} refLabel={order.title}
      title="付款成功" message={paidMessage}/>}
    {order.status === "complete" && !order.partnerGift && <DeliveryNotice code={order.code} refLabel={isVibePay ? `订单号 ${order.id}` : undefined} summaryOnly={!resolvedDeliveryText} {...completion(order, isVibePay)}>
      {resolvedDeliveryText && <DeliveryContents text={resolvedDeliveryText}/>}
    </DeliveryNotice>}
    {qrOpen && canPay && !isVibePay && <dialog ref={qrDialog} className="muse-dialog muse-payment-dialog" aria-labelledby="qr-title" onCancel={() => setQrOpen(false)}>
      <button className="muse-dialog-x" type="button" aria-label="关闭收款码" onClick={() => setQrOpen(false)}><X size={18}/></button>
      <h2 id="qr-title">{label}扫码付款</h2><p className="muse-qr-total">请支付 <strong>¥{total}</strong></p>
      {collectionCode}
    </dialog>}
  </div>;
}
export function RecentOrders({ orders, onOpen }: { orders: StoreOrder[]; onOpen: (order: StoreOrder) => void }) {
  if (!orders.length) return null;
  return <div className="muse-saved-orders"><h3>本次访问的订单</h3>{orders.map(order => <button key={order.id} type="button" onClick={() => onOpen(order)}><ShoppingBag size={14}/><span>{order.code} · {order.title}</span><ArrowRight size={15}/></button>)}</div>;
}
