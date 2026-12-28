"use client";

import Image from "next/image";
import { Gem } from "lucide-react";
import { useEffect, useState } from "react";
import { christmasGift } from "@/lib/products";
import { standardPartner } from "./free-partner";
import { formatMoney } from "./catalog";
import { LightSleigh } from "./LightSleigh";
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
  const [flight, setFlight] = useState<"waiting" | "sprite" | "light" | "landed">("waiting");
  const flying = flight === "sprite" || flight === "light";

  useEffect(() => {
    let stopped = false, timer = 0;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sheet = new window.Image();
    const connection = (navigator as Navigator & {connection?: {saveData?:boolean; effectiveType?:string}}).connection;
    let ready = false;
    function land() {
      stopped = true;
      window.clearTimeout(timer);
      setFlight("landed");
    }
    function depart() {
      if (stopped || document.hidden) return;
      document.removeEventListener("visibilitychange", depart);
      if (motion.matches || flightPlayed || document.querySelector("dialog[open]")) return land();
      flightPlayed = true;
      setFlight(ready ? "sprite" : "light");
      timer = window.setTimeout(land, 5200);
    }
    async function arrive() {
      if (stopped) return;
      // Avoid fetching the large sprite on metered connections. Never skip Santa
      // because the sheet timed out, and never swap artwork halfway through a drop.
      const lowData = connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? "");
      if (!flightPlayed && !motion.matches && !lowData && typeof sheet.decode === "function") {
        sheet.fetchPriority = "low";
        sheet.src = assets + "sleigh.webp";
        ready = await Promise.race([
          sheet.decode().then(() => true, () => false),
          new Promise<false>(resolve => { timer = window.setTimeout(() => resolve(false), 850); }),
        ]);
        window.clearTimeout(timer);
        if (!ready) sheet.removeAttribute("src");
      }
      if (stopped) return;
      if (document.hidden) document.addEventListener("visibilitychange", depart);
      else depart();
    }
    queueMicrotask(() => void arrive());
    motion.addEventListener("change", land);
    return () => {
      stopped = true;
      motion.removeEventListener("change", land);
      document.removeEventListener("visibilitychange", depart);
      window.clearTimeout(timer);
      sheet.removeAttribute("src");
    };
  }, []);

  return <div className="noel-gifts" role="group" aria-label="圣诞礼物" data-flight={flying ? "flying" : flight}>
    {flying && <span className="noel-flight" aria-hidden="true">
      <span className="noel-sleigh">
        {flight === "sprite" ? <span className="noel-strip">
          <span className="noel-sheet" style={{ backgroundImage: `url("${assets}sleigh.webp")` }}/>
        </span> : <LightSleigh/>}
      </span>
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
            <DropImage canopy/>
            <i/><i/><i/><i/>
          </span>}
          <DropImage/>
        </span>
        <span className="noel-hint">{label} <strong>{hint}</strong></span>
      </button>;
    })}
  </div>;
}

function DropImage({canopy = false}: {canopy?: boolean}) {
  const [ready, setReady] = useState(false);
  return <span className={canopy ? "noel-silk" : "noel-parcel"} data-ready={ready}>
    <Image src={assets + (canopy ? "canopy.webp" : "parcel.webp")} width={canopy ? 320 : 300}
      height={canopy ? 176 : 292} alt="" loading="eager" onLoad={event => setReady(event.currentTarget.naturalWidth > 0)}/>
  </span>;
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
