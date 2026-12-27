"use client";

import { useState } from "react";
import { formatMoney } from "./catalog";

export type ProfitDay = {
  day: string;
  orders: number;
  receipts: number;
  refunds: number;
  cost: number | null;
  grossBase: number | null;
  gross: number | null;
  commission: number | null;
  profit: number | null;
  missing: number;
  estimated: number;
  uncertain: number;
  review: number;
};

export function money(value: number | null) {
  if (value == null) return "—";
  return (value < 0 ? "−¥" : "¥") + formatMoney(Math.abs(value));
}

export function profitNote(row: ProfitDay, afterCommission: boolean) {
  if ((afterCommission ? row.profit : row.gross) == null) return "待核实";
  const partial = row.missing || (afterCommission && row.uncertain);
  return [partial && "部分订单", row.estimated > 0 && "含估算"].filter(Boolean).join(" · ");
}

function total(rows: ProfitDay[]): ProfitDay {
  function sum(key: keyof Omit<ProfitDay,"day">) {
    return rows.reduce((n,row) => n + (row[key] ?? 0), 0);
  }
  const orders = sum("orders");
  function subtotal(key: "cost" | "grossBase" | "gross" | "commission" | "profit") {
    return !orders || rows.some(row => row.orders && row[key] != null) ? sum(key) : null;
  }
  return {
    day: "合计", orders, receipts: sum("receipts"), refunds: sum("refunds"),
    cost: subtotal("cost"), grossBase: subtotal("grossBase"), gross: subtotal("gross"),
    commission: subtotal("commission"), profit: subtotal("profit"),
    missing: sum("missing"), estimated: sum("estimated"), uncertain: sum("uncertain"), review: sum("review"),
  };
}

const metrics = [
  ["receipts","确认收款"],["gross","毛利"],["profit","分佣后利润"],
] as const;
type Metric = (typeof metrics)[number][0];

function ProfitTrend({rows,period,onReview}:{rows:ProfitDay[];period:ProfitDay;onReview:(day:string)=>void}) {
  const [metric,setMetric]=useState<Metric>("profit");
  const [selected,setSelected]=useState("");
  const visible=[...rows].reverse();
  const current=visible.find(row=>row.day===selected) ?? rows[0];
  const values=visible.map(day=>day[metric]??0);
  const high=Math.max(0,...values),low=Math.min(0,...values);
  const span=high-low || 1;
  const zero=100*(-low)/span;
  const note=(row:ProfitDay,key:Metric)=>key==="receipts"?"":profitNote(row,key==="profit");
  const name=metrics.find(([key])=>key===metric)![1];
  const currency=(amount:number|null)=>amount==null?"待核实":money(amount);
  return <div className="profit-insights">
    <div className="profit-measures" role="group" aria-label="切换趋势指标">
      {metrics.map(([key,label])=>
        <button key={key} type="button" aria-pressed={metric===key} onClick={()=>setMetric(key)}>
          <span>{label}</span>
          <b data-loss={(period[key]??0)<0}>{currency(period[key])}</b>
          {note(period,key) && <small>{note(period,key)}</small>}
        </button>)}
    </div>
    <figure className="profit-trend" aria-label={name+"趋势"}>
      <figcaption>
        <b>{current.day.slice(5).replace("-","/")}</b>
        <span>{current.orders} 单</span>
        <span>{name} <strong data-loss={(current[metric]??0)<0}>{currency(current[metric])}</strong></span>
        {current[metric]!=null && note(current,metric) && <span>{note(current,metric)}</span>}
        {current.review>0 && <button type="button" onClick={()=>onReview(current.day)}>核实 {current.review} 单 ›</button>}
      </figcaption>
      <div className="profit-plot">
        <span className="profit-axis" style={{bottom:zero+"%"}} aria-hidden="true"/>
        {visible.map((row,i)=>{
          const value=row[metric],negative=(value??0)<0;
          const text=[row.day,name,currency(value),value!=null?note(row,metric):""].filter(Boolean).join(" ");
          return <button key={row.day} type="button" title={text} aria-label={text}
            aria-pressed={row.day===current.day} onFocus={()=>setSelected(row.day)}
            onPointerEnter={e=>{if(e.pointerType==="mouse")setSelected(row.day);}}
            onClick={()=>setSelected(row.day)}>
            <span aria-hidden="true" data-kind={value==null?"missing":negative?"loss":value===0?"zero":note(row,metric)?"partial":"known"}
              style={{bottom:(negative?zero+100*values[i]/span:zero)+"%",height:Math.abs(values[i])*100/span+"%"}}/>
            <i aria-hidden="true">{visible.length===7 || i===0 || i===visible.length-1 || i%6===0 && i<visible.length-5 ? row.day.slice(5).replace("-","/") : ""}</i>
          </button>;
        })}
      </div>
      <div className="profit-legend">
        <span>每日{name}</span>{low<0 && <span data-mark="loss">亏损</span>}
        {visible.some(row=>row[metric]!=null && note(row,metric)) && <span data-mark="partial">部分或估算</span>}
        {visible.some(row=>row[metric]==null) && <span data-mark="missing">待核实</span>}
      </div>
    </figure>
  </div>;
}

export function DailyProfit({ rows, onReview }: { rows: ProfitDay[]; onReview: (day: string) => void }) {
  const [days,setDays] = useState(7);
  if (rows.length < days) return <p role="status">正在加载每日利润…</p>;
  const visible = rows.slice(0, days);
  const period = total(visible);
  return <section className="daily-profit" aria-label="每日利润">
    <header>
      <h2>每日利润</h2>
      <div>{[7,30].map(n => <button key={n} type="button" aria-pressed={days === n}
        onClick={() => setDays(n)}>近 {n} 天</button>)}</div>
    </header>
    <p>按北京时间核款日统计 · 共 {period.orders} 单 · 客单价 {money(period.orders ? Math.round(period.receipts / period.orders) : null)}</p>
    <ProfitTrend rows={visible} period={period} onReview={onReview}/>
    {period.review > 0 && <p className="profit-review">
      {period.review} 单待核实 · 缺成本 {period.missing} 单 · 暂定成本 {period.estimated} 单 · 佣金待核实 {period.uncertain} 单
    </p>}
    <div className="profit-scroll" tabIndex={0} role="region" aria-label="每日收款和利润明细">
      <table>
        <thead><tr>{["核款日","单数","营业额","退款冲正","采购成本","毛利","毛利率","代理佣金","分佣后利润","待核实"].map(label =>
          <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{[period,...visible].map(row =>
          <tr key={row.day}>
            <th scope="row">{row === period ? row.day : row.day.slice(5)}</th>
            <td>{row.orders}</td>
            <td>{money(row.receipts)}</td>
            <td>{money(row.refunds)}</td>
            <td>{money(row.cost)}</td>
            <td data-loss={(row.gross ?? 0) < 0}>{money(row.gross)}<small>{profitNote(row,false)}</small></td>
            <td>{row.gross != null && row.grossBase && row.grossBase > 0 ? (100 * row.gross / row.grossBase).toFixed(1)+"%" : "—"}</td>
            <td>{money(row.commission)}</td>
            <td data-loss={(row.profit ?? 0) < 0}><b>{money(row.profit)}</b><small>{profitNote(row,true)}</small></td>
            <td>{!row.review ? "—" : row === period ? row.review+" 单" :
              <button type="button" aria-label={row.day+" 待核实 "+row.review+" 单"} onClick={() => onReview(row.day)}>{row.review} 单 ›</button>}</td>
          </tr>)}</tbody>
      </table>
    </div>
    <footer>
      <p>营业额为确认收款。已登记退款冲正按原核款日全额扣回，保留采购成本。毛利 = 营业额 − 退款 − 采购成本，毛利率按扣除退款后的收款计算。</p>
      <p>分佣后利润再扣除代理佣金，未扣另计的支付手续费和固定开支。缺成本的订单暂不计入成本、毛利、毛利率、佣金及利润。暂定成本参与估算，佣金冻结或未知的订单暂不计入佣金及分佣后利润。</p>
    </footer>
  </section>;
}
