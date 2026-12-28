"use client";

import Image from "next/image";
import { Gem } from "lucide-react";
import { useEffect, useState } from "react";
import { christmasGift } from "@/lib/products";
import { standardPartner } from "./free-partner";
import { formatMoney } from "./catalog";
import "./christmas.css";

const base = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/sites/muse/";
const assets = base + "noel/";
// Replay on a full page load, never on a tab switch or when a dialog closes.
let flightPlayed = false;

export type GiftKind = "gpt" | "partner";
export type GiftStatus = "available" | "checking" | "offline" | "busy" | "soldOut" | "paused" | "lowerPrice";
const gifts = [
  { kind: "gpt", label: "GPT", name: "ChatGPT Plus", offer: christmasGift },
  { kind: "partner", label: "合伙人", name: standardPartner.label, offer: standardPartner },
] as const;
const stateLabels = { checking: "查询中", offline: "重试", busy: "核款中", soldOut: "已领完", paused: "暂停", lowerPrice: "店内更优" };

export function ChristmasGift({ status, partnerOpened, onChoose }: {
  status: GiftStatus; partnerOpened: boolean;
  onChoose: (kind: GiftKind) => void;
}) {
  const [flight, setFlight] = useState<"waiting" | "flying" | "landed">("waiting");
  const flying = flight === "flying";

  useEffect(() => {
    let stopped = false;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function land() {
      stopped = true;
      setFlight("landed");
    }
    async function arrive() {
      if (motion.matches || flightPlayed) return false;
      const sheet = new window.Image();
      sheet.src = assets + "sleigh.webp";
      await sheet.decode();
      if (stopped || document.hidden || document.querySelector("dialog[open]")) return false;
      flightPlayed = true;
      return true;
    }
    let timeout = window.setTimeout(land, 2500);
    arrive().catch(() => false).then(play => {
      if (stopped) return;
      window.clearTimeout(timeout);
      setFlight(play ? "flying" : "landed");
      if (play) timeout = window.setTimeout(land, 5000);
    });
    motion.addEventListener("change", land);
    return () => {
      stopped = true;
      motion.removeEventListener("change", land);
      window.clearTimeout(timeout);
    };
  }, []);

  return <div className="noel-gifts" role="group" aria-label="圣诞礼物" data-flight={flight}>
    {flying && <span className="noel-flight" aria-hidden="true">
      <span className="noel-sleigh" style={{ backgroundImage: `url("${assets}sleigh.webp")` }} />
      <span className="noel-flurry">{Array.from({ length: 12 }, (_, i) =>
        <i key={i} style={{ animationDelay: -i * .073 + "s", top: (i * 37 % 90) + "%" }} />)}</span>
    </span>}
    {gifts.map(({ kind, label, name, offer }) => {
      const hint = kind === "partner" && partnerOpened ? "已开通"
        : kind === "gpt" && status !== "available" ? stateLabels[status]
        : "¥" + formatMoney(offer.priceCents).replace(/\.00$/, "");
      return <button key={kind} type="button" className="noel-trigger" data-gift={kind}
        aria-label={`打开${name}礼物 · ${hint}`} aria-haspopup="dialog"
        onAnimationEnd={event => {
          if (kind === "gpt" && event.target === event.currentTarget && event.animationName === "noel-fall") {
            setFlight("landed");
          }
        }}
        onClick={() => onChoose(kind)}>
        <span className="noel-airdrop" aria-hidden="true">
          {flying && <span className="noel-canopy">
            <Image src={assets + "canopy.webp"} width={320} height={176} alt="" loading="eager" />
            <i/><i/><i/><i/>
          </span>}
          <Image src={assets + "parcel.webp"} width={300} height={292} alt="" loading="eager" />
        </span>
        <span className="noel-hint">{label} <strong>{hint}</strong></span>
      </button>;
    })}
  </div>;
}

// Keep the original opening effect in the checkout header, without a second claim screen.
export function GiftArt({ kind }: { kind: GiftKind }) {
  return <span className="noel-art" aria-hidden="true">
    <Image src={assets + "box.webp"} width={126} height={123} className="noel-box" alt="" loading="eager"/>
    <Image src={assets + "lid.webp"} width={126} height={123} className="noel-lid" alt="" loading="eager"/>
    <span className="noel-coin">
      {kind === "partner" ? <Gem size={19}/> : <Image src={base + "openai-mark.svg"} width={20} height={20} alt="" loading="eager"/>}
    </span>
  </span>;
}
