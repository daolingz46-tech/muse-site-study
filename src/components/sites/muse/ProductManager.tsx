"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";

export type EditableProduct = {
  id: string;
  title: string;
  category: string;
  description: string;
  priceCents: number;
  goodsNo: string | null;
  instructions: string | null;
  active: boolean;
};

type Props = {
  api: (path: string, input?: unknown) => Promise<unknown>;
  item: EditableProduct | null;
  categories: string[];
  onSaved: (title: string, active: boolean) => void;
  close: () => void;
};

export function ProductEditor({ api, item, categories, onSaved, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? "").trim();
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    const active = action ? action === "publish" : !!item?.active;
    const matched = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(field("price"));
    if (!matched) return setError("请填写正确的售价，最多两位小数。");
    const priceCents = Number(matched[1])*100 + Number((matched[2] || "").padEnd(2,"0"));
    if (priceCents <= 0) return setError("售价须大于零。");
    if (!active && item?.active && !window.confirm("保存修改并下架「"+item.title+"」？已生成的订单和现有库存会保留。")) return;
    setBusy(true);
    setError("");
    try {
      await api("custom-products", {
        id:item?.id, title:field("title"), category:field("category"), description:field("description"),
        priceCents, goodsNo:field("goodsNo"), instructions:field("instructions"), active,
      });
      onSaved(field("title"), active);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试。");
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="goods-entry product-editor" aria-labelledby="custom-product-title"
    onCancel={event=>{event.preventDefault();if(!busy)close();}}>
    <header>
      <h2 id="custom-product-title">{item ? "编辑商品" : "添加商品"}</h2>
      <button type="button" disabled={busy} aria-label="关闭" onClick={close}><X size={18}/></button>
    </header>
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <label>商品名称<input name="title" required maxLength={100} defaultValue={item?.title}/></label>
        <div className="product-fields">
          <label>商品系列<input name="category" required maxLength={40} list="product-series" placeholder="选择或输入系列" defaultValue={item?.category}/></label>
          <datalist id="product-series">{categories.map(name=><option key={name} value={name}/>)}</datalist>
          <label>售价（元）<input name="price" required inputMode="decimal" placeholder="0.00" defaultValue={item ? (item.priceCents/100).toFixed(2) : ""}/></label>
        </div>
        <label>商品介绍<textarea name="description" required rows={3} maxLength={1200} defaultValue={item?.description} placeholder="商品内容、使用条件和售后说明"/></label>
        <label>货源商品编号（选填）<input name="goodsNo" maxLength={30} defaultValue={item?.goodsNo || ""} placeholder="例如 G12345678"/></label>
        <label>交付教程（选填）<textarea name="instructions" rows={3} maxLength={2000} defaultValue={item?.instructions || ""} placeholder="填写使用或兑换说明"/></label>
        {error && <p role="alert">{error}</p>}
      </fieldset>
      <footer>
        <button type="submit" disabled={busy} className="wb-primary" value="publish">{busy?"保存中…":item?.active?"保存修改":"保存并上架"}</button>
        <button type="submit" disabled={busy} className="product-secondary" value="offline">{item?.active?"保存并下架":"暂不上架"}</button>
      </footer>
    </form>
  </dialog>;
}
