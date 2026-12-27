import Image from "next/image";
import {
  ArrowUpRight, BarChart3, Box, CheckCheck, ChevronRight, ClipboardList,
  LogOut, Settings2, ShieldCheck, Truck, Users, Volume2, VolumeX, Wallet,
} from "lucide-react";
import { formatMoney, storeName } from "./catalog";
import { money, profitNote, type ProfitDay } from "./DailyProfit";

const sections = [
  { id: "orders", icon: ClipboardList, label: "订单", short: "订单", title: "订单工作台" },
  { id: "goods", icon: Box, label: "商品与库存", short: "商品", title: "商品与库存" },
  { id: "stats", icon: BarChart3, label: "经营统计", short: "统计", title: "经营统计" },
  { id: "settings", icon: Settings2, label: "设置与工具", short: "设置", title: "设置与工具" },
  { id: "agent-list", icon: Users, label: "代理管理", short: "代理", title: "代理管理" },
] as const;

export type OwnerSection = typeof sections[number]["id"];
type HeaderProps = {
  section: OwnerSection;
  onSelect: (next: OwnerSection) => void;
  pendingReviews: number;
  sound: boolean;
  onSound: () => void;
  onLogout: () => void;
  offline: boolean;
};

function OwnerTopbar({ section, onSelect, pendingReviews, onLogout }: Pick<HeaderProps, "section" | "onSelect" | "pendingReviews" | "onLogout">) {
  const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
  return (
      <header className="owner-header">
        <div className="owner-topbar">
          <div className="owner-identity">
            <Image src={base + "/sites/muse/store-logo.png"} width={34} height={34} alt="" />
            <strong>{storeName}</strong>
            <span>管理中心</span>
          </div>
          <nav aria-label="管理工作台" className="owner-nav">
            {sections.map(({ id, icon: Icon, label, short }) => (
              <button key={id} type="button"
                aria-label={id === "agent-list" && pendingReviews > 0 ? `代理管理，${pendingReviews} 项待办` : label}
                aria-current={section === id ? "page" : undefined} onClick={() => onSelect(id)}>
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span><span>{short}</span>
                {id === "agent-list" && pendingReviews > 0 && <b className="wb-payout-badge" title="待处理申请与提现">{pendingReviews}</b>}
              </button>
            ))}
          </nav>
          <div className="owner-controls">
            <a href={base + "/"} target="_blank" rel="noreferrer">打开商店 <ArrowUpRight size={15} /></a>
            <button type="button" onClick={onLogout} aria-label="退出" title="退出">
              <LogOut size={16} /><span>退出</span>
            </button>
          </div>
        </div>
      </header>
  );
}

export function OwnerHeader({ section, onSelect, pendingReviews, sound, onSound, onLogout, offline }: HeaderProps) {
  return (
    <>
      <OwnerTopbar section={section} onSelect={onSelect} pendingReviews={pendingReviews} onLogout={onLogout}/>
      <div className="owner-title">
        <h1>{sections.find(item => item.id === section)?.title}</h1>
        {section === "orders" && <>
          <span className={offline ? "owner-sync is-paused" : "owner-sync"}>
            {offline ? "同步失败" : "每 5 秒刷新"}
          </span>
          <button type="button" onClick={onSound} aria-label={sound ? "订单提示音已开启 · 试听" : "点击开启订单提示音"}>
            {sound ? <Volume2 size={16} /> : <VolumeX size={16} />}
            {sound ? "试听提示音" : "开启提示音"}
          </button>
        </>}
      </div>
    </>
  );
}

export type OrderSummary = {
  gifts?: number;
  partnerGifts?: number;
  total: number;
  awaiting: number;
  processing: number;
  completed: number;
  revenueCents: number;
  todayCents: number;
};

export function OrderOverview({ summary, todayProfit, filter, select, openStats }: {
  summary: Omit<OrderSummary, "todayCents"> & { todayCents: number | null };
  todayProfit?: ProfitDay;
  filter: string;
  select: (status: string) => void;
  openStats: () => void;
}) {
  return (
    <section className="owner-overview" aria-label="订单概览">
      {[
        { key: "reported", label: "待核实到账", count: summary.awaiting, icon: ShieldCheck },
        { key: "processing", label: "待交付", count: summary.processing, icon: Truck },
        { key: "complete", label: "已完成", count: summary.completed, icon: CheckCheck },
      ].map(({ key, label, count, icon: Icon }) => (
        <button key={key} type="button" className={`owner-summary owner-${key}`}
          aria-pressed={filter === key} onClick={() => select(filter === key ? "" : key)}>
          <span className="owner-figure"><Icon size={20} /></span>
          <span>{label}</span>
          <strong>{count.toLocaleString("zh-CN")}</strong>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      ))}
      <article className="owner-summary owner-revenue">
        <span className="owner-figure"><Wallet size={20} /></span>
        <span>今日确认收款</span>
        <strong>{summary.todayCents==null?"—":"¥"+formatMoney(summary.todayCents)}</strong>
      </article>
      {todayProfit && (["gross","profit"] as const).map(key=>{
        const profit=key==="profit", note=profitNote(todayProfit,profit);
        return <button key={key} type="button" className={"owner-summary "+(profit?"owner-net-profit":"owner-profit")} onClick={openStats}>
          <span className="owner-figure"><BarChart3 size={20} /></span>
          <span>{profit?"今日分佣后利润":"今日毛利"}</span>
          <strong data-loss={(todayProfit[key]??0)<0}>{todayProfit[key]==null?"待核实":money(todayProfit[key])}</strong>
          <ChevronRight size={16} aria-hidden="true" />
          <small>{todayProfit[key]!=null && note ? note+" · ":""}查看趋势 ›</small>
        </button>;
      })}
    </section>
  );
}
