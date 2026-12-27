"use client";

import { token30Key } from "@/lib/products";
import { isMuseAccount, parseStockCards } from "@/lib/stock-cards";
import { useMemo, useEffect, useRef, useState, type FormEvent } from "react";
import { BookOpen, CalendarDays, PackagePlus, X } from "lucide-react";

type Batch = {
  product: string; tradeNo: string; quantity: number; held: number;
  content: string | null; expiresOn: string | null; updatedAt: number | null;
};
type Options = { template: string; batches: Batch[] };
type Props = {
  item: { key: string; title: string };
  editing: boolean;
  api: (path: string, data: unknown) => Promise<unknown>;
  close: () => void;
  refresh: () => void;
};

export function ProductStockDialog({item, editing, api, close, refresh}: Props) {
  const [price,setPrice]=useState("");
  const ref = useRef<HTMLDialogElement>(null);
  const [options,setOptions] = useState<Options>();
  const [index,setIndex] = useState(0);
  const [source,setSource] = useState("");
  const [content,setContent] = useState("");
  const [expiresOn,setExpiry] = useState("");
  const [cards,setCards] = useState("");
  const [redeemUrl,setUrl] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [done,setDone] = useState("");
  const [today] = useState(()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10));
  const current = options?.batches[index];
  const needsUrl = item.key==="geminiPro3m" || item.key===token30Key;
  const limited = item.key==="muse310";
  const muse=isMuseAccount(item.key);
  const parsed=useMemo(()=>parseStockCards(item.key,cards),[item.key,cards]);
  const lines=parsed.cards.length;

  function loadBatch(batch?: Batch) {
    setContent(batch?.content ?? "");
    setExpiry(batch?.expiresOn ?? "");
    setSource(batch?.content ? "current" : "");
    setError("");
  }
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    let active=true;
    void api("product-stock",{action:"list",key:item.key}).then(data=>{
      if (!active) return;
      const value=data as Options;
      setOptions(value);
      if (editing) loadBatch(value.batches[0]);
      else if (item.key===token30Key) { setSource("default"); setContent(value.template); }
    }).catch(()=>{ if (active) setError("读取教程失败，请重新打开。"); });
    return ()=>{active=false;dialog.close();};
  },[item.key,editing,api]);

  function choose(value:string) {
    const batch=value==="current" ? current : options?.batches[Number(value)];
    setSource(value);
    setContent(value==="default" ? options?.template || "" : batch?.content || "");
    setExpiry(batch?.expiresOn || "");
    setError("");
  }
  async function submit(event:FormEvent) {
    event.preventDefault();
    if (busy || !options || done || parsed.error) return;
    setBusy(true); setError("");
    try {
      const result=await api("product-stock",{
        key:item.key,content,expiresOn,
        ...(editing && current ? {action:"update",product:current.product,tradeNo:current.tradeNo,updatedAt:current.updatedAt}
          : {action:"import",cards,redeemUrl,unitCents:price?Math.round(Number(price)*100):null}),
      }) as {added:number;skipped:number};
      setCards(""); setUrl("");
      setDone(editing ? "已更新该批次教程。待发订单可重新发货。" : `成功入库 ${result.added} 份，跳过重复或已使用的卡密 ${result.skipped} 份。`);
      refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "请稍后重试"); }
    finally {setBusy(false);}
  }
  return <dialog ref={ref} className="goods-entry" aria-labelledby="entry-title"
    onCancel={event=>{event.preventDefault();if(!busy) close();}}>
    <header><div>
      <h2 id="entry-title">{editing?<BookOpen size={20}/>:<PackagePlus size={20}/>}{editing?"批次教程":"卡密入库"}</h2>
      <p>{item.title}</p>
    </div><button type="button" disabled={busy} aria-label="关闭" onClick={close}><X size={20}/></button></header>
    {done ? <div className="entry-result"><p role="status">{done}</p><button className="wb-primary" onClick={close}>完成</button></div>
    : !options ? <p role="status">{error || "正在读取教程…"}</p>
    : editing && !current ? <p>暂无待发卡密。入库时可为新批次设置教程。</p>
    : <form onSubmit={submit}>
      <fieldset disabled={busy}>
        {editing ? <label>选择批次
          <select value={index} onChange={e=>{const i=Number(e.target.value);setIndex(i);loadBatch(options.batches[i]);}}>
            {options.batches.map((b,i)=><option key={i} value={i}>{b.expiresOn && b.expiresOn<today?"已过期 · ":""}{b.tradeNo} · {b.quantity} 份{b.held>0?"（含预留 "+b.held+" 份）":""}</option>)}
          </select>
          <small>仅影响该批次未发出的卡密，已发送的邮件保持原样。</small>
        </label> : <>
          <label>本批每份成本（元）
            <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="可选，按单份实际进价填写" value={price} onChange={e=>setPrice(e.target.value)}/>
            <small>只用于新入库的卡密。分批拿货可分别设置单价。</small>
          </label>
          <label>{muse?"Muse 账号":"卡密内容"} · {lines} / {parsed.limit} 份
            <textarea required autoComplete="off" spellCheck={false} rows={4} maxLength={muse?600000:28000} value={cards}
              onChange={e=>{setCards(e.target.value);setError("");}} placeholder={muse?"邮箱----接码网址\n或分两行粘贴：\n邮箱\n接码网址":"每行一份完整卡密，请勿导入已发出的内容"}/>
            {muse && <small>每份含邮箱和接码网址，可同行或相邻两行，支持空格、制表符和分隔线。</small>}
            {parsed.error ? <small className="entry-invalid" role="alert">{parsed.error}</small> :
              lines>0 && <small role="status">已识别 {lines} 份{muse?"完整账号":"卡密"}，本次重复 {parsed.count-lines} 份</small>}
            {item.key===token30Key && <small>每行只填一张 30 亿兑换码，下面填写本批通用兑换链接。核实到账后自动发货，请勿混入 300 亿卡。</small>}
            {limited && <small>绝版号由店主在 16688 手动采购并发货，不自动消耗库存。</small>}
          </label>
          {needsUrl && <label>兑换地址<input required type="url" pattern="https://.+" maxLength={500} placeholder="https://" value={redeemUrl} onChange={e=>setUrl(e.target.value)}/></label>}
        </>}
        <label>使用教程
          <select required value={source} onChange={e=>choose(e.target.value)}>
            <option value="" disabled>请选择教程</option>
            {editing && current?.content && <option value="current">当前批次教程</option>}
            {options.template && <option value="default">商品默认教程</option>}
            <option value="new">自定义教程</option>
            {options.batches.map((b,i)=>b.content && (!editing || i!==index) &&
              <option value={i} key={i}>沿用 {b.tradeNo}{b.expiresOn?" · 至 "+b.expiresOn:""}</option>)}
          </select>
        </label>
        {source && <label>发货说明 · 可修改
          <textarea required rows={5} maxLength={3000} placeholder="填写操作步骤和使用链接，发货时随卡密发送" value={content} onChange={e=>setContent(e.target.value)}/>
        </label>}
        <label><span><CalendarDays size={15}/> 教程到期日（选填）</span>
          <input type="date" min={today} value={expiresOn} onChange={e=>setExpiry(e.target.value)}/>
          <small>{expiresOn && expiresOn<today?"已过期，请核对教程后更新日期。":"按北京时间计算，到期日次日零点暂停本批次发货。留空表示长期有效。"}</small>
        </label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>取消</button>
        <button className="wb-primary" disabled={busy || !source || !content.trim() || (!editing && (!lines || !!parsed.error))}>
          {busy?"保存中…":editing?"更新本批教程":`确认入库 ${lines} 份`}
        </button>
      </footer>
    </form>}
  </dialog>;
}
