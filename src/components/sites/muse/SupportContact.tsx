import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { storeApiUrl } from "./store-api";

export type Contact = {wechat:string;qq:string;qrKey:string|null};
export const qrUrl=(key:string)=>storeApiUrl("/api/support-qr?key="+encodeURIComponent(key));

const groupNumber = "617839897";

export function SupportGroup() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copyGroup() {
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(groupNumber);
      setCopied(true);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      window.prompt("请手动复制售后 QQ 群号", groupNumber);
    }
  }

  return <button className="muse-group-copy" type="button" onClick={copyGroup}
    aria-label={"复制售后 QQ 群号 " + groupNumber}>
    <span>QQ群 {groupNumber}</span>
    {copied ? <Check size={14} aria-hidden="true"/> : <Copy size={14} aria-hidden="true"/>}
    <span aria-live="polite">{copied ? "已复制" : "复制"}</span>
  </button>;
}

export function SupportContact({contact}:{contact:Contact}) {
  const [message,setMessage]=useState("");
  return <div className="support-contact">
    <strong>售后联系</strong>
    {([["微信",contact.wechat],["QQ",contact.qq]] as const).map(([name,value])=>value &&
      <div key={name}><span>{name}　{value}</span>
        <button type="button" onClick={async()=>{
          try {await navigator.clipboard.writeText(value);setMessage(name+"已复制");}
          catch {window.prompt("手动复制"+name,value);}
        }}>复制{name}</button>
      </div>)}
    {contact.qrKey && <a href={qrUrl(contact.qrKey)} target="_blank" rel="noreferrer">
      <Image unoptimized src={qrUrl(contact.qrKey)} alt="售后微信二维码" width={124} height={124}/>
      点开微信二维码
    </a>}
    {message && <small role="status">{message}</small>}
  </div>;
}
