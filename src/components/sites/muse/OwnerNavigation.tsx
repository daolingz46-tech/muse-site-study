import Link from "next/link";
import Image from "next/image";
import {
  ArrowUpRight, BarChart3, Box, CheckCheck, ChevronRight, ClipboardList,
  LogOut, Settings2, ShieldCheck, Truck, Users, Volume2, VolumeX, Wallet,
} from "lucide-react";
import { formatMoney, storeName } from "./catalog";

const sections = [
  { id: "orders", icon: ClipboardList, label: "订单", short: "订单", title: "订单工作台" },
  { id: "goods", icon: Box, label: "商品与库存", short: "商品", title: "商品与库存" },
  { id: "stats", icon: BarChart3, label: "经营统计", short: "统计", title: "经营统计" },
  { id: "settings", icon: Settings2, label: "设置与工具", short: "设置", title: "设置与工具" },
] as const;

export type OwnerSection = typeof sections[number]["id"];
type HeaderProps = {
  section: OwnerSection;
  onSelect: (next: OwnerSection) => void;
  payouts: number;
  sound: boolean;
  onSound: () => void;
  onLogout: () => void;
  offline: boolean;
};

export function OwnerTopbar({ section, onSelect, payouts, onLogout, busy }: {
  section: OwnerSection | "agents";
  onSelect?: (section: OwnerSection) => void;
  payouts: number;
  onLogout: () => void;
  busy?: boolean;
}) {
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
              section === "agents" ? <Link key={id} href={"/admin/?view="+id} aria-label={label}>
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span><span>{short}</span>
              </Link> : <button key={id} type="button" aria-label={label}
                aria-current={section === id ? "page" : undefined} onClick={() => onSelect?.(id)}>
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span><span>{short}</span>
              </button>
            ))}
            <Link href="/admin/agents/" aria-current={section==="agents"?"page":undefined} aria-label={payouts > 0 ? `代理管理，${payouts} 笔提现` : "代理管理"}>
              <Users size={17} aria-hidden="true" />
              <span>代理管理</span><span>代理</span>
              {payouts > 0 && <b className="wb-payout-badge" title="待处理提现">{payouts}</b>}
            </Link>
          </nav>
          <div className="owner-controls">
            <a href={base + "/"} target="_blank" rel="noreferrer">打开商店 <ArrowUpRight size={15} /></a>
            <button type="button" disabled={busy} onClick={onLogout} aria-label="退出" title="退出">
              <LogOut size={16} /><span>退出</span>
            </button>
          </div>
        </div>
      </header>
  );
}

export function OwnerHeader({ section, onSelect, payouts, sound, onSound, onLogout, offline }: HeaderProps) {
  return (
    <>
      <OwnerTopbar section={section} onSelect={onSelect} payouts={payouts} onLogout={onLogout}/>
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
  total: number;
  awaiting: number;
  processing: number;
  completed: number;
  revenueCents: number;
  todayCents: number;
};

export function OrderOverview({ summary, filter, select }: {
  summary: OrderSummary;
  filter: string;
  select: (status: string) => void;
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
        <strong>¥{formatMoney(summary.todayCents)}</strong>
      </article>
    </section>
  );
}
