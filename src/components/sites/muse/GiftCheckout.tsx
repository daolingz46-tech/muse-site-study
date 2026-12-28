"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { preload } from "react-dom";
import { ArrowRight, Check, CircleCheck, X } from "lucide-react";
import { validDeliveryAddress } from "@/lib/delivery-address";
import { christmasGift } from "@/lib/products";
import { GiftArt, type GiftKind, type GiftStatus } from "./ChristmasGift";
import { formatMoney, plusTerms } from "./catalog";
import { freePartnerAccess, resendSeconds, standardPartner } from "./free-partner";
import { createStoreOrder, lookupStoreOrder, storeApiUrl, type CreateStoreOrder } from "./store-api";
import { readSavedOrders, saveOrder } from "./saved-orders";
import { SupportContact, SupportGroup, type Contact } from "./SupportContact";
import type { StoreOrder } from "./OrderFlow";

const unavailable = {
  checking: "正在确认 GPT 礼物名额…",
  offline: "暂时无法获取 GPT 礼物名额，请重试。",
  soldOut: "这份礼物已领完。谢谢你的参与！",
  paused: "这份礼物暂时不能购买，请稍后再来。",
  busy: "名额正在等待支付或核款，未付款的名额到期后会释放。",
  lowerPrice: "店内同款价格已低于或等于礼物价，请在 GPT 商品区查看。",
};

type Receipt = Pick<StoreOrder, "id" | "token">;
let creating: Promise<StoreOrder> | undefined;
let receipt: Receipt | undefined;
const receiptKey = "muse-noel-receipt-gpt";

function lastReceipt() {
  if (receipt) return receipt;
  try {
    const id = sessionStorage.getItem(receiptKey);
    return id ? readSavedOrders().find(saved => saved.id === id) : undefined;
  } catch { return undefined; }
}

// Only GPT creates a payment. A saved receipt must never replace free signup.
export function rememberGiftOrder(order: StoreOrder) {
  if (!order.christmasGift) return;
  if (["expired", "cancelled", "complete"].includes(order.status)) {
    if (lastReceipt()?.id !== order.id) return;
    receipt = undefined;
    try { sessionStorage.removeItem(receiptKey); } catch { /* Optional. */ }
  } else if (receipt?.id !== order.id) {
    receipt = { id: order.id, token: order.token };
    try { sessionStorage.setItem(receiptKey, order.id); } catch { /* Optional. */ }
  }
}

function checkGift(order: StoreOrder) {
  if (order.christmasGift !== true)
    throw new Error("未能核对礼物订单，请通过我的订单查询，切勿重复支付。");
}

type GiftProps = {
  kind: GiftKind; status: GiftStatus; plusPrice: number; support?: Contact;
  referralDetails: () => Pick<CreateStoreOrder, "referralCode" | "verifyReferral">;
  onClose: () => void; onReady: (order: StoreOrder) => void; refresh: () => Promise<boolean>;
  opened: boolean; onActivated: () => void;
};

export function GiftCheckout(props: GiftProps) {
  const partner = props.kind === "partner";
  return <>
    <div className="muse-buy-head noel-head">
      <button type="button" aria-label="关闭下单窗口" onClick={props.onClose}><X size={19}/></button>
      <GiftArt kind={props.kind}/>
      <div><span>圣诞礼物{!partner && " · 限量 " + christmasGift.limit + " 份"}</span>
        <h2>{partner ? standardPartner.label : "ChatGPT Plus 成品号"}</h2>
        <p>{partner ? "永久有效 · 利润分成 " + standardPartner.shareBps / 100 + "%" : "独享 1 个月 · 全程质保"}</p>
      </div>
    </div>
    {partner ? <PartnerGift opened={props.opened} onActivated={props.onActivated}/> : <PlusGift {...props}/>}
  </>;
}

function PartnerGift({opened, onActivated}: Pick<GiftProps, "opened" | "onActivated">) {
  const [busy, setBusy] = useState<"send" | "check" | null>(null);
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");
  const [retryIn, setRetryIn] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const code = useRef<HTMLInputElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (sentTo) code.current?.focus();
  }, [sentTo]);
  useEffect(() => {
    if (!retryIn || opened) return;
    const timer = setTimeout(() => setRetryIn(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [retryIn, opened]);

  async function submit(send: boolean) {
    if (!form.current || busy || opened) return;
    const data = new FormData(form.current);
    const field = (name: string) => String(data.get(name) || "").trim();
    const email = sentTo || field("email").toLowerCase();
    setBusy(send ? "send" : "check");
    setError("");
    try {
      await freePartnerAccess({applicant: field("applicant"), channel: field("channel"), intro: field("intro"), email},
        send ? undefined : field("code"), true);
      if (send) {
        setSentTo(email);
        setRetryIn(resendSeconds);
        if (code.current) { code.current.value = ""; code.current.focus(); }
      } else onActivated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "开通失败，请稍后重试。");
    } finally { setBusy(null); }
  }

  if (opened) return <div className="noel-state" role="status">
    <CircleCheck size={42} className="noel-success" aria-hidden="true"/>
    <p className="noel-success-title">标准合伙人已开通</p>
    <p>已验证邮箱。进入工作台即可复制你的专属推广链接。</p>
    <a className="muse-primary" href="/agent/">进入代理工作台 <ArrowRight size={16}/></a>
  </div>;

  return <form className="muse-checkout-viewport noel-form" ref={form} onSubmit={event => {
    event.preventDefault();
    void submit(!sentTo);
  }} onChange={() => setError("")}>
    <div className="noel-price"><strong>¥{standardPartner.priceCents / 100}</strong><span>免费开通</span></div>
    <fieldset disabled={!!busy} hidden={!!sentTo}>
      <div className="noel-fields">
        <label>怎么称呼你<input name="applicant" autoComplete="name" maxLength={60} pattern=".*\S.*" required placeholder="姓名或昵称"/></label>
        <label>推广渠道<select name="channel"><option>社群</option><option>内容平台</option><option>个人网站</option></select></label>
      </div>
      <label>渠道名称或简介<input name="intro" maxLength={120} required pattern=".*\S.*" placeholder="例如，数码产品交流群"/></label>
      <label>联系邮箱<input type="email" name="email" ref={emailField} maxLength={254} required pattern=".+@.+[.].+"
        autoComplete="email" placeholder="用于验证和登录工作台"/></label>
      <p className="noel-info">每个邮箱限开通一次。验证后即可使用，无需付款。</p>
    </fieldset>
    {sentTo && <fieldset disabled={!!busy}>
      <p role="status" className="noel-info">请查收 <b>{sentTo}</b> 的最新验证码，5 分钟内有效。</p>
      <label>邮箱验证码<input name="code" ref={code} required inputMode="numeric" autoComplete="one-time-code"
        pattern="[0-9]{8}" maxLength={8} placeholder="请输入 8 位验证码"/></label>
      <div className="noel-code-actions">
        <button type="button" onClick={() => {
          setSentTo(""); setError(""); setRetryIn(0);
          requestAnimationFrame(() => emailField.current?.focus());
        }}>更换邮箱</button>
        <button type="button" disabled={retryIn > 0} onClick={() => void submit(true)}>
          {retryIn > 0 ? retryIn + " 秒后可重发" : "重新发送验证码"}</button>
      </div>
    </fieldset>}
    {error && <p className="muse-error" role="alert">{error}</p>}
    <button className="muse-primary" type="submit" disabled={!!busy} aria-busy={!!busy}>
      {busy === "send" ? "正在发送验证码…" : busy === "check" ? "正在开通…" : sentTo ? "确认免费开通" : "获取邮箱验证码"}
      {!busy && <ArrowRight size={16}/>}
    </button>
    <p className="noel-login">已有账号？<a href="/agent/">登录工作台</a></p>
  </form>;
}

function PlusGift({status, plusPrice, support, referralDetails, onReady, refresh}: GiftProps) {
  const price = formatMoney(christmasGift.priceCents).replace(/\.00$/, "");
  const [method, setMethod] = useState<"alipay" | "wechat">("alipay");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [resume, setResume] = useState(() => Boolean(creating || lastReceipt()));
  const [attempt, setAttempt] = useState(0);
  const [submission, setSubmission] = useState<Promise<StoreOrder> | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const request = useRef<{key: string; id: string} | null>(null);
  const busy = Boolean(submission);
  if (!resume && status === "available") preload(storeApiUrl("/api/payment-qr/" + method), { as: "image" });

  useEffect(() => {
    let active = true;
    const ref = resume && lastReceipt();
    const pending = submission ?? creating ?? (ref && lookupStoreOrder(ref.id, ref.token));
    if (!pending) return;
    pending.then(order => {
      if (!active || panel.current?.closest("dialog")?.hasAttribute("data-closing")) return;
      checkGift(order);
      if (resume && (order.status === "expired" || order.status === "cancelled")) {
        rememberGiftOrder(order);
        setResume(false);
        setError("上次付款窗口已关闭。若已扣款，请通过我的订单核查，切勿重复支付。");
        void refresh();
        return;
      }
      onReady(order);
    }).catch(cause => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "暂时无法获取订单，请稍后再试。");
      setSubmission(null);
      if (!lastReceipt()) setResume(false);
      void refresh();
    });
    return () => { active = false; };
  }, [attempt, onReady, refresh, resume, submission]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resume || status !== "available" || busy || creating) return;
    const email = String(new FormData(event.currentTarget).get("email") || "").trim();
    if (!validDeliveryAddress(email)) {
      setError("收件邮箱格式有误，请检查 @ 后的域名和小数点。");
      return;
    }
    setError("");
    const key = JSON.stringify([email,method]);
    if (request.current?.key !== key) request.current = {key, id: crypto.randomUUID()};
    creating = createStoreOrder({ ...referralDetails(), product: "gpt", planId: christmasGift.planId, christmasGift: true,
      expectedUnitPriceCents: christmasGift.priceCents, quantity: 1, email, method, acceptedTerms: true }, request.current.id)
      .then(order => {
        checkGift(order);
        if (order.method !== method || order.email?.toLowerCase() !== email.toLowerCase())
          throw new Error("订单信息与填写内容不一致，请先查单，切勿重复付款。");
        saveOrder(order);
        rememberGiftOrder(order);
        return order;
      }).finally(() => { creating = undefined; });
    setSubmission(creating);
  }

  return <div ref={panel} className="noel-panel">
    {resume ? <div className="noel-state">
      {error ? <><p className="muse-error" role="alert">{error}</p>
        <button type="button" className="muse-primary" onClick={() => { setError(""); setAttempt(n => n + 1); }}>重新查询订单</button></>
        : <p role="status">正在恢复上次订单，请勿重复付款…</p>}
    </div> : status !== "available" && !busy ? <div className="noel-state">
      <p role="status">{unavailable[status]}</p>
      {error && <p className="muse-error" role="alert">{error}</p>}
      <button type="button" className="muse-primary" disabled={checking || status === "checking"} onClick={async () => {
        setChecking(true);
        setError(await refresh() ? "" : "暂时无法查询名额，请稍后重试。");
        setChecking(false);
      }}>{checking || status === "checking" ? "查询中…" : "重新查询名额"}</button>
    </div> : <form className="muse-checkout-viewport noel-form" onSubmit={submit} onChange={() => setError("")}>
      <div className="noel-price"><strong>¥{price}</strong><s>¥{formatMoney(plusPrice)}</s>
        <span>立减 ¥{formatMoney(plusPrice - christmasGift.priceCents).replace(/\.00$/, "")}</span></div>
      <fieldset disabled={busy}>
        <label>收件邮箱<input type="email" name="email" maxLength={254} required pattern=".+@.+[.].+"
          autoComplete="email" placeholder="用于接收账号资料"/></label>
        <label>支付方式<select name="method" value={method} onChange={event => setMethod(event.target.value === "wechat" ? "wechat" : "alipay")}>
          <option value="alipay">支付宝</option><option value="wechat">微信支付</option>
        </select></label>
        <p className="noel-info">每个邮箱限领一份，名额保留 15 分钟。请在付款时备注 4 位订单码，付款后在本页提交核款。</p>
        <details className="muse-product-summary"><summary>购买须知</summary>
          {plusTerms.map(term => <div key={term.title}><strong>{term.title}</strong><p>{term.body}</p></div>)}
          <div className="muse-group-row"><strong>售后</strong><SupportGroup /></div>
        </details>
        {support && <SupportContact contact={support}/>}
        <div className="muse-agreement"><label><input type="checkbox" required/>
          <span className="muse-checkbox-art"><Check size={11} strokeWidth={3}/></span><span>我已阅读并同意购买须知</span></label></div>
      </fieldset>
      {error && <p className="muse-error" role="alert">{error}</p>}
      <button className="muse-primary" type="submit" disabled={busy} aria-busy={busy}>
        {busy ? "正在准备付款码…" : <>{method === "alipay" ? "支付宝" : "微信"}支付 ¥{price} <ArrowRight size={16}/></>}
      </button>
    </form>}
  </div>;
}
