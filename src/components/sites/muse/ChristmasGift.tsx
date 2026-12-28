"use client";

import Image from "next/image";
import { ArrowRight, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { christmasGift } from "@/lib/products";
import { formatMoney } from "./catalog";
import "./christmas.css";

const base = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/sites/muse/";
const assets = base + "noel/";
const flightKey = "muse-noel-flight-2026";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function GiftFlight() {
  const [flight, setFlight] = useState<"waiting" | "flying" | "landed">("waiting");
  const flying = flight === "flying";
  useEffect(() => {
    let stopped = false;
    async function arrive() {
      if (reducedMotion()) return false;
      try { if (sessionStorage.getItem(flightKey)) return false; } catch { /* Private browsing. */ }
      const sheet = new window.Image();
      sheet.src = assets + "parcel.webp";
      await sheet.decode();
      if (stopped || document.hidden || document.querySelector("dialog[open]")) return false;
      try { sessionStorage.setItem(flightKey, "1"); } catch { /* The gift still works. */ }
      return true;
    }
    const timeout = window.setTimeout(() => {
      stopped = true;
      setFlight("landed");
    }, 2500);
    arrive().catch(() => false).then(play => {
      if (stopped) return;
      window.clearTimeout(timeout);
      setFlight(play ? "flying" : "landed");
    });
    return () => { stopped = true; window.clearTimeout(timeout); };
  }, []);

  return <>
    {flying && <span className="noel-flight" aria-hidden="true">
      <Image className="noel-flight-gift noel-flight-gift-primary" src={assets+"parcel.webp"} width={300} height={292} alt="" loading="eager" />
      <Image className="noel-flight-gift noel-flight-gift-extra" src={assets+"parcel.webp"} width={300} height={292} alt="" loading="eager" />
      <span className="noel-flurry">{Array.from({length:12}, (_,i) =>
        <i key={i} style={{animationDelay: -i * .073 + "s", top: (i * 37 % 90) + "%"}} />)}</span>
    </span>}
    <span className="noel-airdrop" data-flight={flight} onAnimationEnd={event => {
      if (event.target === event.currentTarget) setFlight("landed");
    }}>
      {flying && <span className="noel-canopy">
        <Image src={assets+"canopy.webp"} width={320} height={176} alt="" loading="eager" />
        <i/><i/><i/><i/>
      </span>}
      <Image src={assets+"parcel.webp"} width={300} height={292} alt="" loading="eager" />
    </span>
    <span className="noel-hint">拆礼物</span>
  </>;
}

function RevealArt() {
  return <div className="noel-art" aria-hidden="true">
    <div className="noel-halo" />
    <div className="noel-stars">{Array.from({length:12}, (_,i) =>
      <i key={i} style={{"--angle": i * 30 + "deg", "--distance": 66 + (i % 3) * 17 + "px"} as CSSProperties}>✦</i>)}</div>
    <Image src={assets+"box.webp"} width={126} height={123} className="noel-box" alt="" loading="eager"/>
    <Image src={assets+"lid.webp"} width={126} height={123} className="noel-lid" alt="" loading="eager"/>
    <Image src={assets+"mystery.webp"} width={62} height={72} className="noel-question" alt="" loading="eager"/>
    <span className="noel-coin">
      <Image src={base+"openai-mark.svg"} width={48} height={48} alt="" loading="eager"/>
    </span>
  </div>;
}

type Props = {
  remaining: number;
  busy: boolean;
  price: number;
  refresh: () => Promise<boolean>;
  onCheckout: (discount: boolean) => void;
  onPartnerGift: () => void;
};

export function ChristmasGift({ remaining, busy, price, refresh, onCheckout, onPartnerGift }: Props) {
  const [opened, setOpened] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [availability, setAvailability] = useState<"checking" | "ready" | "error">("checking");
  const dialog = useRef<HTMLDialogElement>(null);
  const discount = remaining > 0 && price > christmasGift.priceCents;
  const total = discount ? christmasGift.priceCents : price;
  const ready = availability === "ready";
  const waiting = discount && busy;
  const retry = availability === "error";

  function check() {
    setAvailability("checking");
    void refresh().then(ok => setAvailability(ok ? "ready" : "error"));
  }

  useEffect(() => {
    if (!opened) return;
    const node = dialog.current!;
    node.showModal();
    const timer = window.setTimeout(() => setRevealed(true), reducedMotion() ? 0 : 1420);
    return () => window.clearTimeout(timer);
  }, [opened]);

  function close() {
    dialog.current?.close();
    setOpened(false);
    setRevealed(false);
  }

  return <>
    <button type="button" className="noel-trigger" aria-label="打开圣诞礼物" aria-haspopup="dialog"
      onClick={() => { setOpened(true); check(); }}>
      <GiftFlight/>
    </button>
    {opened && createPortal(
      <dialog ref={dialog} className="noel-dialog" aria-label="圣诞礼物"
        onCancel={event => { event.preventDefault(); close(); }}
        onClick={event => { if (event.target === event.currentTarget) close(); }}>
        <div className="noel-stage">
          <button aria-label="关闭礼物" className="noel-close" onClick={close}><X size={18}/></button>
          <RevealArt/>
          {revealed && <div className="noel-voucher" aria-live="polite">
            <h2>ChatGPT Plus 成品账号</h2>
            <p>独享 1 个月 · 全程质保</p>
            {ready ? <>
              <div className="noel-price"><span>¥</span>{Number(formatMoney(total))}
                {discount && <s>¥{Number(formatMoney(price))}</s>}
              </div>
              <p className="noel-count">{remaining === 0 ? christmasGift.soldOut :
                waiting ? "名额正在支付或核款中，请稍后再试" : discount ? `限量 ${christmasGift.limit} 份` : "当前已享店内优惠价"}</p>
            </> : <p className="noel-loading">{retry ? "暂时无法核对名额，请重试" : "正在核对名额…"}</p>}
            <button className="noel-claim" disabled={!ready && !retry} onClick={() => {
              if (retry || waiting) return check();
              close();
              onCheckout(discount);
            }}>
              {retry || waiting ? "重新查询" : !ready ? "查询中…" : discount ? "领取优惠" : "按当前价下单"} <ArrowRight size={18}/>
            </button>
            <button className="noel-partner-claim" type="button" onClick={onPartnerGift}>🎁 另有 10 份标准合伙人礼物，4.9 元开通</button>
            {ready && discount && <small>每个邮箱限一份，核实收款后计入</small>}
          </div>}
        </div>
      </dialog>, document.body)}
  </>;
}
