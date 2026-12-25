import Image from "next/image";
import { useState } from "react";
import { storeApiUrl } from "./store-api";

export type Contact = {wechat:string;qq:string;qrKey:string|null};
export const qrUrl=(key:string)=>storeApiUrl("/api/support-qr?key="+encodeURIComponent(key));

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
