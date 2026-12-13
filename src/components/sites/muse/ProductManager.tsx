"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";

type Product = {id:string;title:string;category:string;description:string;priceCents:number;goodsNo:string;instructions:string;active:boolean};
type Draft = {id?:string;title:string;category:string;description:string;price:string;goodsNo:string;instructions:string;active:boolean};
type Api = (path:string, input?:unknown)=>Promise<unknown>;
const blank = ():Draft => ({title:"",category:"",description:"",price:"",goodsNo:"",instructions:"",active:false});
export function ProductManager({api}:{api:Api}) {
  const [items,setItems]=useState<Product[]>([]), [draft,setDraft]=useState<Draft|null>(null), [busy,setBusy]=useState(false), [error,setError]=useState(""), [notice,setNotice]=useState("");
  const ref=useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState(false);
  const request = useRef({ revision: 0 });
  const load = useCallback(async () => {
    const id = ++request.current.revision;
    try {
      const result = await api("custom-products") as { items?: Product[] };
      if (!Array.isArray(result?.items)) throw new Error("商品列表暂时无法读取");
      if (id === request.current.revision) {
        setItems(result.items);
        setLoaded(true);
        setError("");
      }
    } catch (cause) {
      if (id === request.current.revision) setError(cause instanceof Error ? cause.message : "读取商品失败");
    }
  }, [api]);
  useEffect(() => {
    const current = request.current;
    const timer = window.setTimeout(() => void load(), 0);
    return () => { window.clearTimeout(timer); current.revision++; };
  }, [load]);
  useEffect(()=>{if(draft && !ref.current?.open)ref.current?.showModal();},[draft]);
  function edit(item:Product){setError("");setDraft({id:item.id,title:item.title,category:item.category,description:item.description,price:(item.priceCents/100).toFixed(2),goodsNo:item.goodsNo || "",instructions:item.instructions || "",active:!!item.active});}
  async function save(event:FormEvent){event.preventDefault();if(!draft || busy)return;const matched=/^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(draft.price.trim());if(!matched){setError("请填写正确的售价，最多两位小数。");return;}const priceCents=Number(matched[1])*100+Number((matched[2]||"").padEnd(2,"0"));if(priceCents<=0){setError("售价须大于零。");return;}setBusy(true);setError("");try{await api("custom-products",{...(draft.id?{id:draft.id}:{}),title:draft.title.trim(),category:draft.category.trim(),description:draft.description.trim(),priceCents,goodsNo:draft.goodsNo.trim(),instructions:draft.instructions.trim(),active:draft.active});setDraft(null);setNotice(draft.active?"商品已保存并上架。":"商品已保存，暂未上架。");await load();}catch(cause){setError(cause instanceof Error?cause.message:"保存失败");}finally{setBusy(false);}}
  return <section className="wb-visitors"><div className="wb-visitor-heading"><div><h2>商品管理</h2><p>自主新增商品、修改介绍和售价。新增商品需核款后手动邮件发货；原有商品暂不可在此编辑。</p></div><button type="button" className="wb-primary" onClick={()=>{setError("");setDraft(blank());}}><Plus size={16}/> 添加商品</button></div>{notice && <p role="status">{notice}</p>}{error && !draft && <p className="wb-error" role="alert">{error} <button type="button" className="wb-action" onClick={() => void load()}>重新加载商品</button></p>}{!loaded ? (!error && <p>正在读取商品…</p>) : items.length ? <div className="wb-catalog">{items.map(item=><article className="wb-catalog-card" key={item.id}><div className="wb-catalog-details"><strong>{item.title}</strong><span>{item.category} · ¥{(item.priceCents/100).toFixed(2)} · {item.active?"已上架":"未上架"}</span><span>货源编号：{item.goodsNo||"未填写"}</span><button type="button" className="wb-catalog-source" onClick={()=>edit(item)}>编辑商品 ›</button></div></article>)}</div>:<p>暂无自主添加的商品。</p>}
  {draft && <dialog ref={ref} className="wb-dialog" onCancel={event=>{if(busy)event.preventDefault();else setDraft(null);}} aria-labelledby="custom-product-title"><button type="button" className="wb-close" onClick={()=>setDraft(null)} disabled={busy} aria-label="关闭"><X size={18}/></button><form onSubmit={save}><h2 id="custom-product-title">{draft.id?"编辑商品":"添加商品"}</h2><label>商品名称<input required maxLength={100} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label><label>商品系列<input required maxLength={40} placeholder="例如：GPT、邮箱" value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}/></label><label>售价（元）<input required inputMode="decimal" value={draft.price} onChange={e=>setDraft({...draft,price:e.target.value})} placeholder="例如 15.80"/></label><label>商品介绍<textarea required rows={4} maxLength={1200} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} placeholder="介绍商品内容、使用条件和售后说明"/></label><label>货源商品编号（选填）<input maxLength={30} value={draft.goodsNo} onChange={e=>setDraft({...draft,goodsNo:e.target.value})} placeholder="例如 G12345678"/></label><label>交付教程（选填）<textarea rows={4} maxLength={2000} value={draft.instructions} onChange={e=>setDraft({...draft,instructions:e.target.value})} placeholder="填写本商品的使用或兑换说明"/></label><label className="wb-check"><input type="checkbox" checked={draft.active} onChange={e=>setDraft({...draft,active:e.target.checked})}/>保存后上架</label>{error && <p role="alert" className="wb-error">{error}</p>}<button className="wb-primary" disabled={busy}>{busy?"正在保存…":"保存商品"}</button></form></dialog>}</section>;
}
