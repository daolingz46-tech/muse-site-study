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
