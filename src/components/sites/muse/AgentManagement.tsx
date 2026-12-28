"use client";
import { DeskFeedback, WorkspaceView } from "./WorkspaceView";
import Image from "next/image";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { formatMoney } from "./catalog";
import { storeApiUrl } from "./store-api";

import { partnerMemberships } from "@/lib/products";

type Agent = { membership?:{tier:string;rateBps:number;source?:"free"|"bonus"|"christmas"|"christmasFree"|"paid";reversed?:number}; applicationEmail?:string|null; selfEmail?:string|null; phoneBound?:number; hasLogin?:number; id: string; name: string; referralCode: string; status: "active" | "disabled"; orderCount: number; completedOrderCount: number; refundedOrderCount:number };
type Rule = { productKey: string; amountCents: number; updatedAt: number };
type Product = { provisionalUnitCents?: number; productKey: string; name: string; priceCents: number; category: string };
type ProductRate = { agentId: string; productKey: string; rateBps: number };
type LoginAccount = Pick<Agent,"id"|"name"|"referralCode"|"status"|"hasLogin"|"phoneBound"|"applicationEmail"|"selfEmail"|"membership">;
type AgentData = { canDelete?:boolean; smsEnabled?:boolean; members?:(LoginAccount & {partnerId:string})[]; rates?: ProductRate[]; agents: Agent[]; rules: Rule[]; products: Product[] };
type Api = (path: string, input?: unknown) => Promise<unknown>;
type Withdrawal = { id: string; agentId: string; agentName: string; amountCents: number; status: string; requestedAt: number; approvedAt: number | null; dueAt: number | null; paidAt: number | null; payoutMethod: "alipay" | "wechat" | null; payoutCodeId:string|null };
type Commission = { orderId: string; code: string; title: string; saleCents: number; agentName: string; amountCents: number | null; payoutInFlight: boolean; state: "active" | "held" | "refunded" | "unconfigured" | "unpaid" | "review" };
type AgentOrderDetail = { code:string; title:string; status:string; amountCents:number; target:string; contactEmail:string|null; createdAt:number; paidAt:number|null; completedAt:number|null; commissionCents:number|null; settlement:string; availableAt:number|null };
function agentActionError(cause: unknown, fallback: string) {
  return cause instanceof Error && "status" in cause && cause.status === 401 ? "工作台登录已过期，请重新登录。" : fallback;
}

class OwnerApiError extends Error { constructor(public status: number, message: string) { super(message); } }
async function ownerApi(path: string, input?: unknown): Promise<unknown> {
  const response = await fetch(storeApiUrl(`/api/admin/owner-${path}`), { method: input === undefined ? "GET" : "POST", headers: input === undefined ? {} : { "Content-Type": "application/json" }, body: input === undefined ? undefined : JSON.stringify(input), credentials: "include", cache: "no-store", signal: AbortSignal.timeout(15000) });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new OwnerApiError(response.status, data?.message || "操作暂时不可用，请稍后重试");
  return data;
}
function ownerDate(value: number | null) { return value ? new Intl.DateTimeFormat("zh-CN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Shanghai" }).format(value) : "—"; }
const withdrawalStatus: Record<string, string> = { pending: "待审核", approved: "已批准，待人工打款", paying: "打款处理中", paid: "已标记打款", rejected: "已拒绝", unknown: "结果待核查" };

function RefundedOrders({api}:{api:Api}) {
  const [rows,setRows]=useState<{code:string;title:string;agentName:string;amountCents:number;commissionCents:number|null;updatedAt:number}[]|null>(null),[page,setPage]=useState(0),[more,setMore]=useState(false),[error,setError]=useState("");
  async function load(n:number){try {const r=await api(`refunded-agent-orders?page=${n}`) as {orders:typeof rows;hasMore:boolean};setRows(r.orders);setPage(n);setMore(r.hasMore);setError("");}catch(e){setError(e instanceof Error?e.message:"读取失败");}}
  return <details className="wb-agent-orders" onToggle={e=>{if(e.currentTarget.open)void load(0)}}><summary>查看已冲正订单</summary><p>这里只记录佣金退款冲正，不代表系统已替客户完成退款。</p>{error && <p role="alert">{error}</p>}{rows?.map(r=><article className="wb-agent-order-detail" key={r.code}><strong>订单 {r.code} · {r.title}</strong><p>代理：{r.agentName} · 订单 ¥{formatMoney(r.amountCents)} · 已冲正佣金 ¥{formatMoney(r.commissionCents ?? 0)}</p><p>冲正时间：{ownerDate(r.updatedAt)}</p></article>)}{rows && !rows.length && <p>暂无已冲正订单</p>}{rows && <div className="wb-withdrawal-actions"><button type="button" disabled={page===0} onClick={()=>void load(page-1)}>上一页</button><span>第 {page+1} 页</span><button type="button" disabled={!more} onClick={()=>void load(page+1)}>下一页</button><button type="button" onClick={()=>void load(page)}>刷新</button></div>}</details>;
}

function AgentOrders({ agent, api }: { agent:Agent; api:Api }) {
  const [rows,setRows]=useState<AgentOrderDetail[]|null>(null), [page,setPage]=useState(0), [more,setMore]=useState(false), [error,setError]=useState(""), [busy,setBusy]=useState(false);
  async function load(next:number) { setBusy(true); setError(""); try { const result=await api(`agent-orders?agentId=${encodeURIComponent(agent.id)}&page=${next}`) as {orders:AgentOrderDetail[];hasMore:boolean}; setRows(result.orders);setMore(result.hasMore);setPage(next); } catch(e) { setError(e instanceof Error?e.message:"读取订单失败"); } finally { setBusy(false); } }
  const states:Record<string,string>={pending:"待付款",reported:"待核款",processing:"待交付",complete:"已完成",expired:"已过期"};
  const settlement:Record<string,string>={cost_pending:"待补录采购成本，暂不结算",unconfigured:"下单时未设置佣金，需店主核查",review:"佣金需核查",awaiting:"等待核款及交付",pending:"待结算（T+1）",matured:"已到结算日",hold:"佣金已冻结",refunded:"佣金已冲正"};
  return <details className="wb-agent-orders" onToggle={e=>{if(e.currentTarget.open && rows===null && !busy) void load(0);}}><summary>查看该代理的订单</summary>
    {error && <p className="wb-error" role="alert">{error}</p>}{busy && <p>正在读取订单…</p>}{rows && !rows.length && <p>暂无订单</p>}
    {rows?.map(row=><article className="wb-agent-order-detail" key={row.code}><strong>订单 {row.code} · {row.title}</strong><p>订单金额 ¥{formatMoney(row.amountCents)} · {row.settlement === "refunded" ? "佣金已冲正（原订单已交付）" : states[row.status] || row.status}</p><p>客户：{row.contactEmail || row.target}</p><p>下单：{ownerDate(row.createdAt)} · 核款：{ownerDate(row.paidAt)} · 交付：{ownerDate(row.completedAt)}</p><p>佣金 {row.commissionCents == null ? "待计算" : "¥" + formatMoney(row.commissionCents)} · {settlement[row.settlement] || "待核查"}{row.settlement === "pending" && row.availableAt ? ` · 预计 ${ownerDate(row.availableAt)} 可结算` : ""}</p></article>)}
    {rows && <div className="wb-withdrawal-actions"><button type="button" className="wb-action" disabled={busy||page===0} onClick={()=>void load(page-1)}>上一页</button><span>第 {page+1} 页</span><button type="button" className="wb-action" disabled={busy||!more} onClick={()=>void load(page+1)}>下一页</button><button type="button" className="wb-action" disabled={busy} onClick={()=>void load(page)}>刷新订单</button></div>}
  </details>;
}

function CommissionControls({onRefund}: {onRefund:()=>void}) {
  const [code, setCode] = useState(""), [reason, setReason] = useState("");
  const [commission, setCommission] = useState<Commission | null>(null), [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const states: Record<Commission["state"], string> = {
    active: "正常", held: "已冻结", refunded: "已退款冲正", unconfigured: "下单时未配置佣金",
    unpaid: "尚未核实收款，无法登记退款", review: "订单或佣金金额异常，请先核对账本",
  };
  const refundOnly = commission?.state === "unconfigured";
  async function lookup(orderCode: string) {
    const data = await ownerApi(`commission?code=${encodeURIComponent(orderCode)}`) as { commission: Commission | null };
    setCommission(data.commission); setSearched(true);
  }
  async function search(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{4}$/.test(code)) { setError("请输入 4 位订单码，包括前导零。"); return; }
    setBusy(true); setError(""); setNotice(""); setCommission(null); setSearched(false);
    try { await lookup(code); } catch (cause) { setError(cause instanceof Error ? cause.message : "查询失败，请稍后重试。"); }
    finally { setBusy(false); }
  }
  async function action(operation: "hold" | "release" | "refund") {
    if (busy || !commission) return;
    if (commission.payoutInFlight) { setError("该代理有提现正在打款或待核查，请先核对并处理完提现，再进行佣金操作。"); return; }
    const note = reason.trim();
    if (note.length < 10 || note.length > 500) { setError("请填写 10 至 500 字的操作原因。"); return; }
    const actionText = operation === "hold" ? "冻结" : operation === "release" ? "解除冻结" : "确认退款冲正";
    const warning = operation === "refund"
      ? (refundOnly ? "本单未计佣，代理余额不变。" : "") + "请确认已向客户退款。此操作只处理佣金，不会向客户转账，确认后无法直接恢复。"
      : operation === "hold" ? "冻结后，该订单佣金将暂停结算。" : "解除冻结后，佣金将按规则重新参与结算。";
    if (!window.confirm(`确认对订单 ${commission.code} 执行“${actionText}”？${warning}`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await ownerApi("commission-action", { orderId: commission.orderId, action: operation, reason: note, requestId: crypto.randomUUID() });
      if (operation==="refund") onRefund();
      await lookup(commission.code); setReason(""); setNotice(refundOnly ? "已登记退款冲正，扣回 ¥0.00，代理余额不变。" : "佣金状态已更新。");
    } catch { setCommission(null); setSearched(false); setError("操作结果未确认。请先重新查询订单状态核对，确认后再决定是否继续，系统不会自动重试。"); }
    finally { setBusy(false); }
  }
  return <div id="commission-review" className="wb-commission-controls"><h3>订单佣金风险管理</h3><p className="wb-agent-help">按平台订单码查询。退款冲正不能直接恢复，请核实后操作。</p>
    <form className="wb-commission-search" onSubmit={search}><label>4 位订单码<input disabled={busy} value={code} onChange={event => { setCode(event.target.value); setCommission(null); setSearched(false); setReason(""); setNotice(""); setError(""); }} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="例如 0123" required/></label><button className="wb-action" disabled={busy}>查询</button></form>
    {error && <p className="wb-error" role="alert">{error}</p>}{notice && <p className="wb-agent-success" role="status">{notice}</p>}
    {searched && !commission && <p className="wb-agent-help">未找到该订单对应的代理佣金。</p>}
    {commission && <div className="wb-commission-result">
      <p><strong>订单 {commission.code} · 代理 {commission.agentName}</strong></p>
      <p>{commission.title} · 订单金额 ¥{formatMoney(commission.saleCents)}</p>
      <p>订单佣金 {commission.amountCents == null ? "成本待核实" : "¥" + formatMoney(commission.amountCents)} · {states[commission.state] || "未知，请核查"}</p>
      {commission.payoutInFlight && <p className="wb-error" role="alert"><strong>该代理有提现正在打款或等待核查，暂不能冻结、解冻或退款冲正。</strong> 这些操作不能撤回外部转账，请先核对流水并处理完相关提现，再重新查询。</p>}
      {refundOnly && <p className="wb-agent-help">本单没有佣金入账。若已向客户退款，可在此登记冲正，扣回 ¥0.00。此操作不会补发佣金或向客户转账。</p>}
      {commission.state === "refunded" && <p className="wb-agent-help">此佣金已退款冲正，不可直接恢复。</p>}
      {(commission.state === "active" || commission.state === "held" || refundOnly) && <>
        <label>操作原因（10 至 500 字）<textarea disabled={busy} value={reason} onChange={event => setReason(event.target.value)} minLength={10} maxLength={500}/></label>
        <div className="wb-withdrawal-actions">
          {commission.state === "active" && <button className="wb-action" type="button" disabled={busy || commission.payoutInFlight} onClick={() => void action("hold")}>冻结佣金</button>}
          {commission.state === "held" && <button className="wb-action" type="button" disabled={busy || commission.payoutInFlight} onClick={() => void action("release")}>解除冻结</button>}
          <button className="wb-action" type="button" disabled={busy || commission.payoutInFlight} onClick={() => void action("refund")}>{refundOnly ? "登记退款冲正（¥0.00）" : "确认退款冲正"}</button>
        </div>
      </>}
    </div>}
  </div>;
}

function WithdrawalManagement() {
  const [loadState, setLoadState] = useState<"loading" | "error" | "ready">("loading");
  const [busy, setBusy] = useState(false);
  const [payoutFilter,setPayoutFilter]=useState("");
  const [clock, setClock] = useState(0);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [verificationNotes, setVerificationNotes] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Withdrawal[]>([]), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [page, setPage] = useState(0), [hasMore, setHasMore] = useState(false);
  const load = useCallback(async (requestedPage: number) => {
    try { const value = await ownerApi(`withdrawals?page=${requestedPage}`) as { withdrawals: Withdrawal[]; page: number; hasMore: boolean }; setRows(value.withdrawals); setPage(value.page); setHasMore(value.hasMore); setLoadState("ready"); setError(""); }
    catch (cause) {
      setRows([]);
      setLoadState("error");
      setError(agentActionError(cause, "读取提现列表失败，请刷新重试。"));
    }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(0), 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => { const first = window.setTimeout(() => setClock(Date.now()), 0); const timer = window.setInterval(() => setClock(Date.now()), 30000); return () => { window.clearTimeout(first); window.clearInterval(timer); }; }, []);
  async function action(row: Withdrawal, operation: "approve" | "reject" | "begin_payout" | "mark_paid" | "mark_unknown" | "release_unpaid") {
    if (busy) return;
    const paymentReference = (references[row.id] || "").trim();
    const verificationNote = (verificationNotes[row.id] || "").trim();
    if (operation === "mark_paid" && (paymentReference.length < 6 || paymentReference.length > 100)) { setError("请输入实际转账流水号，长度为 6 至 100 个字符。"); return; }
    if (operation === "release_unpaid" && (verificationNote.length < 10 || verificationNote.length > 500)) { setError("请填写 10 至 500 字的核查说明，说明如何确认没有转账。"); return; }
    const prompt = operation === "approve" ? `批准 ${row.agentName} 的 ¥${formatMoney(row.amountCents)} 提现？批准后次日安排人工打款。` : operation === "reject" ? `拒绝 ${row.agentName} 的 ¥${formatMoney(row.amountCents)} 提现？` : operation === "begin_payout" ? `确认锁定 ${row.agentName} 的 ¥${formatMoney(row.amountCents)} 提现并开始人工打款？系统不会自动转账。` : operation === "mark_unknown" ? "确认标记打款结果待核查？请先在线下查清转账状态，避免重复打款。" : operation === "release_unpaid" ? `你已核对收款记录和转账流水，确认没有向 ${row.agentName} 转账 ¥${formatMoney(row.amountCents)}？确认后将释放这笔提现。` : `请确认你已人工向 ${row.agentName} 支付 ¥${formatMoney(row.amountCents)}，并且输入的流水号来自这笔转账。此操作不会自动转账。`;
    if (!window.confirm(prompt)) return;
    setBusy(true); setError(""); setNotice("");
    try { await ownerApi("withdrawal-action", { id: row.id, action: operation, ...(operation === "mark_paid" ? { paymentReference } : {}), ...(operation === "release_unpaid" ? { confirmedNoTransfer: true, verificationNote } : {}) }); setReferences(current => ({ ...current, [row.id]: "" })); setVerificationNotes(current => ({ ...current, [row.id]: "" })); await load(page); setNotice(operation === "mark_paid" ? "已记录人工打款状态。" : operation === "begin_payout" ? "提现已锁定，请线下核对收款资料后人工转账。" : operation === "mark_unknown" ? "已标记待核查，请勿重复打款。" : operation === "release_unpaid" ? "已记录核查并释放未转账提现。" : "审核结果已保存。"); }
    catch (cause) { await load(page); setError(operation === "begin_payout" && cause instanceof OwnerApiError && cause.status === 409 ? `${cause.message} 请先核对提现状态和转账记录，勿再次转账。` : "操作结果未确认，请先核对提现状态和转账记录，再决定是否重试。"); }
    finally { setBusy(false); }
  }
  async function changePage(next: number) { if (busy || next < 0) return; setBusy(true); setNotice(""); try { await load(next); } finally { setBusy(false); } }
  const visible=rows.filter(row=>!payoutFilter || row.status===payoutFilter);
  return <div id="payout-review" className="wb-withdrawals"><div className="wb-agent-section-title"><h3>代理提现审核</h3><button className="wb-action" type="button" disabled={busy} onClick={() => void changePage(page)}>刷新</button></div>
    <p className="wb-agent-help">批准后的北京时间次日，先锁定提现，再线下人工转账；确认成功后填写真实转账流水号。系统不会自动转账。</p>
    <DeskFeedback message={notice} error={error} close={()=>{setError("");setNotice("");}}/>
    {loadState==="error" && <p className="wb-error">暂时无法读取提现记录，请刷新后核对。</p>}
    {loadState === "loading" && <p>正在读取提现申请…</p>}
    {loadState==="ready" && !!rows.length && <div className="desk-filter-result">
      <label>本页状态 <select disabled={busy} value={payoutFilter} onChange={e=>setPayoutFilter(e.target.value)}>
        <option value="">全部状态</option>
        {Object.entries(withdrawalStatus).map(([key,name])=><option key={key} value={key}>{name} · {rows.filter(r=>r.status===key).length}</option>)}
      </select></label>
      <strong>{visible.length} 笔 · 申请金额 ¥{formatMoney(visible.reduce((total,r)=>total+r.amountCents,0))}</strong>
    </div>}
    {loadState === "ready" && (visible.length ? <div className="wb-withdrawal-list">{visible.map(row => <article className="wb-withdrawal-card" key={row.id}>
      <div className="wb-agent-card-heading"><strong>{row.agentName}</strong><strong>¥{formatMoney(row.amountCents)}</strong></div>
      <p>收款方式：{row.payoutMethod === "alipay" ? "支付宝" : row.payoutMethod === "wechat" ? "微信" : "旧申请未提供，请联系代理"}</p>{row.payoutCodeId && <details><summary>查看收款码</summary><Image unoptimized width={240} height={240} src={storeApiUrl(`/api/admin/owner-payout-code?withdrawalId=${encodeURIComponent(row.id)}`)} alt={`${row.agentName}的收款码`} className="wb-payout-preview"/></details>}<p className="desk-payout" data-state={row.status}>{withdrawalStatus[row.status] || row.status}</p><p>申请：{ownerDate(row.requestedAt)} · 批准：{ownerDate(row.approvedAt)} · 可安排打款：{ownerDate(row.dueAt)}（北京时间）</p>{row.paidAt && <p>打款记录：{ownerDate(row.paidAt)}</p>}
      {row.status === "unknown" && <p className="wb-error">打款结果待核查。请先查明转账状态，切勿重复打款；确认成功后填写真实流水号。</p>}
      <div className="wb-withdrawal-actions">
        {row.status === "pending" && <button className="wb-primary" type="button" disabled={busy} onClick={() => void action(row, "approve")}>批准提现</button>}
        {(row.status === "pending" || row.status === "approved") && <button className="wb-action" type="button" disabled={busy} onClick={() => void action(row, "reject")}>拒绝</button>}
        {row.status === "approved" && <button className="wb-action" type="button" disabled={busy || !row.dueAt || clock < row.dueAt} onClick={() => void action(row, "begin_payout")}>锁定并开始人工打款</button>}
        {row.status === "paying" && <button className="wb-action" type="button" disabled={busy} onClick={() => void action(row, "mark_unknown")}>标记结果待核查</button>}
      </div>
      {(row.status === "paying" || row.status === "unknown") && <form className="wb-payment-reference" onSubmit={event => { event.preventDefault(); void action(row, "mark_paid"); }}><label>实际转账流水号<input value={references[row.id] || ""} onChange={event => setReferences(current => ({ ...current, [row.id]: event.target.value }))} minLength={6} maxLength={100} autoComplete="off" required/></label><button className="wb-primary" disabled={busy}>确认已人工打款</button></form>}
      {row.status === "unknown" && <form className="wb-payment-reference" onSubmit={event => { event.preventDefault(); void action(row, "release_unpaid"); }}><label>确认没有转账的核查说明（10 至 500 字）<textarea value={verificationNotes[row.id] || ""} onChange={event => setVerificationNotes(current => ({ ...current, [row.id]: event.target.value }))} minLength={10} maxLength={500} required/></label><p>只在核对后确认没有转账时使用，提交前将再次要求确认。</p><button className="wb-action" disabled={busy}>确认未转账并释放</button></form>}
    </article>)}</div> : <p className="wb-agent-help">{payoutFilter?"本页没有符合条件的申请。":"当前页暂无提现申请。"}{payoutFilter && <button type="button" className="desk-reset" onClick={()=>setPayoutFilter("")}>查看本页全部</button>}</p>)}
    {loadState === "ready" && <div className="wb-withdrawal-pagination"><p className="wb-agent-help">待处理申请优先，每页最多 50 条。处理后列表顺序可能变化，请返回第一页复查。</p><div className="wb-withdrawal-actions"><button className="wb-action" type="button" disabled={busy || page === 0} onClick={() => void changePage(page - 1)}>上一页</button><span>第 {page + 1} 页</span><button className="wb-action" type="button" disabled={busy || !hasMore} onClick={() => void changePage(page + 1)}>下一页</button></div></div>}
  </div>;
}

function moneyCents(input: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(input)) return null;
  const [whole, fraction = ""] = input.split(".");
  const cents = Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

function AgentRate({ agent, data, busy, save }: {
  agent: Agent;
  data: AgentData;
  busy: boolean;
  save: (agent: Agent, product: Product | null, rate: number | null) => Promise<boolean>;
}) {
  const [key, setKey] = useState("");
  const [draft, setDraft] = useState<string | null>(null);
  const rates = data.rates?.filter(r => r.agentId === agent.id) ?? [];
  const all = key === "*";
  const product = data.products?.find(p => p.productKey === key);
  const first=rates.find(r=>r.productKey===data.products?.[0]?.productKey);
  const uniform=first && data.products.every(p=>rates.some(r=>r.productKey===p.productKey && r.rateBps===first.rateBps));
  const current = all ? (uniform ? first : undefined) : rates.find(r => r.productKey === key);
  const value = draft ?? (current ? String(current.rateBps / 100) : "");
  const rate = moneyCents(value.trim());
  const valid = rate !== null && rate <= 10000;
  return <details className="wb-agent-orders">
    <summary>商品分佣 · {rates.length ? rates.length + " 项专属比例" : "按商品默认佣金"}</summary>
    <p>佣金 =（整单成交额 − 订单成本）× 比例。手动设置的商品成本优先，按下单时的单价计佣。亏损按 0 元计，缺成本暂不结算。</p>
    <label>选择商品
      <select value={key} disabled={busy} onChange={event => { setKey(event.target.value); setDraft(null); }}>
        <option value="">请选择商品</option>
        <option value="*" disabled={!data.products?.length}>全部商品（{data.products?.length} 款）</option>
        {data.products?.map(p => {
          const rule = rates.find(r => r.productKey === p.productKey);
          return <option value={p.productKey} key={p.productKey}>{p.name} · {rule ? rule.rateBps / 100 + "%" : "默认"}</option>;
        })}
      </select>
    </label>
    {(all || product) && <form onSubmit={event => {
      event.preventDefault();
      if (valid) void save(agent, product ?? null, rate).then(ok=>{if(ok)setDraft(null);});
    }}>
      <p>{all ? (current?"当前统一按毛利的 "+current.rateBps/100+"% 分佣。":rates.length?"各商品按单独规则分佣。":"当前使用商品默认佣金。")+"保存将覆盖在售商品规则，新品需另设。" : current ? "当前按毛利的 " + current.rateBps / 100 + "% 分佣" : "当前使用商品默认佣金"}</p>
      <label>毛利分佣比例（%）<input inputMode="decimal" value={value} placeholder="例如 12.5" onChange={event => setDraft(event.target.value)} disabled={busy}/></label>
      {valid && product?.provisionalUnitCents!=null
        ? <p>售价 ¥{formatMoney(product.priceCents)} · 商品成本 ¥{formatMoney(product.provisionalUnitCents)} · 预计佣金 ¥{formatMoney(Math.round(Math.max(0,product.priceCents-product.provisionalUnitCents)*rate/10000))}</p>
        : valid ? <p>例如成交 ¥100，成本 ¥60，佣金 ¥{formatMoney(Math.round(rate * 0.4))}</p> : <p>请输入 0 到 100，最多两位小数。</p>}
      <div className="wb-agent-card-actions">
        <button className="wb-action" disabled={busy || !valid || rate === current?.rateBps}>{current && current.rateBps===rate?"✓ 已保存":all ? "应用到全部商品" : "保存比例"}</button>
        {current && product && <button type="button" className="wb-action" disabled={busy} onClick={() => { void save(agent, product, null).then(ok=>{if(ok)setDraft(null);}); }}>恢复商品固定佣金</button>}
      </div>
    </form>}
  </details>;
}

function RuleEditor({ product, rule, disabled, save }: { product: Product; rule?: Rule; disabled: boolean; save: (productKey: string, cents: number) => Promise<void> }) {
  const [value, setValue] = useState(rule ? formatMoney(rule.amountCents) : "");
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = moneyCents(value.trim());
    if (cents === null || cents > product.priceCents) { setError("请输入不超过商品售价的金额，最多两位小数。"); return; }
    setError("");
    await save(product.productKey, cents);
  }
  return <form className="wb-agent-rule" onSubmit={submit}>
    <div><strong>{product.name}</strong><span>售价 ¥{formatMoney(product.priceCents)}{product.provisionalUnitCents!=null && " · 商品成本 ¥"+formatMoney(product.provisionalUnitCents)} · {rule ? `当前佣金 ¥${formatMoney(rule.amountCents)}` : "未配置（订单暂按 0 元记录）"}</span>{rule && rule.amountCents > product.priceCents && <p className="wb-error" role="alert">当前佣金高于商品售价，请及时调整。</p>}</div>
    <div className="wb-agent-rule-input"><label htmlFor={`rule-${product.productKey}`}>每单佣金（元）</label><input id={`rule-${product.productKey}`} inputMode="decimal" value={value} placeholder="0.00" onChange={e => setValue(e.target.value)} disabled={disabled}/><button className="wb-action" disabled={disabled || moneyCents(value.trim())===rule?.amountCents}>{rule && moneyCents(value.trim())===rule.amountCents?"✓ 已保存":"保存"}</button></div>
    {error && <p className="wb-error" role="alert">{error}</p>}
  </form>;
}

function SelfEmail({account,api,reload}:{account:LoginAccount;api:Api;reload:()=>Promise<boolean>}) {
  const [email,setEmail]=useState(account.selfEmail || "");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const saved=account.selfEmail || "";
  const application=account.applicationEmail;
  if (application===undefined) return null;
  async function save(event:FormEvent) {
    event.preventDefault();
    if (busy || email.trim()===saved) return;
    if (!email.trim() && !window.confirm("清除补录的本人邮箱？已关联的邮箱仍用于识别自购。")) return;
    setBusy(true);
    setMessage("");
    try {
      await api("agent-self-email",{id:account.id,email:email.trim()});
      setEmail(email.trim());
      setMessage(await reload() ? "已保存，仅对新订单生效。" : "已保存，请刷新查看。");
    } catch (e) { setMessage(e instanceof Error ? e.message : "保存失败，请刷新后重试。"); }
    finally { setBusy(false); }
  }
  return <details className="wb-agent-orders">
    <summary>自购不分佣 · {application || saved ? "已登记本人邮箱" : "补录本人邮箱"}</summary>
    <form onSubmit={save}>
      <p className="wb-agent-help">本人登录状态或本人邮箱匹配时，使用自己的推广链接下单不计佣金。只影响新订单。</p>
      {application && <p className="wb-agent-help">关联邮箱　{application}</p>}
      <label>{application ? "补充本人邮箱" : "代理本人邮箱"}
        <input type="email" maxLength={254} autoComplete="off" placeholder="填写已核实的邮箱" value={email}
          onChange={e=>{setEmail(e.target.value);setMessage("");}} disabled={busy}/>
      </label>
      <div className="wb-agent-card-actions">
        <button className="wb-action" disabled={busy || email.trim()===saved}>{busy?"保存中…":!email.trim() && saved?"清除补录邮箱":"保存邮箱"}</button>
        {message && <small role="status">{message}</small>}
      </div>
    </form>
  </details>;
}

function LoginDetails({account,api,reload,member=false}:{reload:()=>Promise<boolean>;account:LoginAccount;api:Api;member?:boolean}) {
  const [issued,setIssued]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [configured,setConfigured]=useState(false);
  useEffect(()=>{
    if (!issued) return;
    const clear=()=>{setIssued("");setMessage("");};
    const timer=setTimeout(clear,120000);
    window.addEventListener("pagehide",clear);
    return ()=>{clearTimeout(timer);window.removeEventListener("pagehide",clear);};
  },[issued]);
  async function reset() {
    if (busy || !window.confirm("确定为 "+account.name+" 生成新密码？旧密码、手机、邮箱、通行密钥、验证器和现有登录会立即失效，新密码仅在本次显示。")) return;
    const password=crypto.randomUUID().replaceAll("-","");
    setBusy(true);setMessage("");
    try {await api("agent-reset",{id:account.id,password});setIssued(password);setConfigured(true);void reload();}
    catch(err){setMessage(err instanceof Error?err.message:"重置结果未确认，请核对后再试");}
    finally {setBusy(false);}
  }
  async function copy(value:string,label:string) {
    try {await navigator.clipboard.writeText(value);setMessage(label+"已复制");}
    catch {setMessage("请手动选择并复制");}
  }
  return <div className="wb-login-detail">
    <SelfEmail key={account.id} account={account} api={api} reload={reload}/>
    <label>{member?"二级 · "+account.name+(account.status==="disabled"?"（停用）":""):"代理"} · 代理编号
      <input readOnly value={account.referralCode} onFocus={e=>e.currentTarget.select()}/>
    </label>
    <div className="wb-agent-card-actions">
      <button type="button" className="wb-action" onClick={()=>void copy(account.referralCode,"账号")}>复制账号</button>
      <span>{account.phoneBound && !issued ? "手机号已绑定" : "手机号未绑定"}</span>
      {!issued && <><span>{configured || account.hasLogin?"登录已开通":"未开通登录"}</span>
        <button type="button" disabled={busy} className="wb-action" onClick={()=>void reset()}>{busy?"保存中…":configured || account.hasLogin?"重置密码":"生成密码"}</button></>}
    </div>
    {issued && <><label>新密码 · 两分钟后隐藏<input readOnly autoComplete="off" value={issued} onFocus={e=>e.currentTarget.select()}/></label>
      <div className="wb-agent-card-actions"><button className="wb-action" type="button" onClick={()=>void copy(issued,"新密码")}>复制新密码</button>
        <button className="wb-action" type="button" onClick={()=>{setIssued("");setMessage("");}}>已保存，隐藏</button></div></>}
    {message && <small role="status">{message}</small>}
  </div>;
}

export function AgentManagement({ api, view }: { api: Api; view: string }) {
  const [data, setData] = useState<AgentData | null>(null);
  const [name, setName] = useState(""), [email, setEmail] = useState("");

  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const isDirectory=view==="agent-list" || view==="agent-rules";
  const [noticeView, setNoticeView] = useState(view);
  if (view !== noticeView) { setNoticeView(view); setNotice(""); }
  const [createOpen, setCreateOpen] = useState(false);
  const load = useCallback(async () => {
    try { setData(await api("agents") as AgentData); setError(""); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "读取代理信息失败"); return false; }
  }, [api]);
  useEffect(() => {
    if(!isDirectory) return;
    const timer = window.setTimeout(() => void load(), 0);
    const sync=()=>void load();
    window.addEventListener("partner-update",sync);
    return () => { window.clearTimeout(timer);window.removeEventListener("partner-update",sync); };
  }, [load,isDirectory]);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!name.trim() || !email.trim()) { setError("请输入代理名称和本人邮箱。"); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const created = await api("agent-create", { name: name.trim(), email:email.trim() }) as { name: string; referralCode: string;sent:boolean };
      setEmail(""); setName(""); setCreateOpen(false);setSearch("");setFilter("");
      setNotice(`已创建 ${created.name}。${created.sent?"激活链接已发送至本人邮箱。":"邮件发送未确认，可用开通邮箱验证码登录。"}`);
      await load();
    } catch (cause) { await load(); setError(agentActionError(cause, "创建结果未确认，请先检查上方代理列表，再决定是否重试。")); }
    finally { setBusy(false); }
  }
  async function removeAgent(account:LoginAccount) {
    if(busy || !data?.canDelete)return;
    const children=childrenOf(account.id);
    if(children.length){
      setNotice("");
      setError("「"+account.name+"」还有 "+children.length+" 位二级代理，请先在该代理下方的二级账号管理中处理。");
      return;
    }
    if(!window.confirm("确定删除「"+account.name+"」（编号尾号 "+account.referralCode.slice(-6)+"）？\n\n删除后无法重新启用，登录、已绑定的验证方式和推广链接将失效。历史订单、佣金和提现记录保留。"))return;
    setBusy(true);setError("");setNotice("");
    try {
      await api("agent-delete",{id:account.id,status:account.status,confirmed:true});
      setNotice("已删除「"+account.name+"」，历史交易记录已保留。");
      await load();
    } catch(cause) {
      await load();
      setError(cause instanceof Error && "status" in cause ? cause.message : "删除结果未确认，请刷新后核对。");
    } finally {setBusy(false)}
  }
  const deleteButton=(account:LoginAccount)=>data?.canDelete&&<button className="wb-action" style={{color:"#af2335",borderColor:"#efb8bd"}} type="button" disabled={busy}
    aria-label={"删除代理 "+account.name} onClick={()=>void removeAgent(account)}>删除代理</button>;
  async function toggle(agent: Agent) {
    if (busy || !window.confirm(agent.status === "active" ? `确定停用“${agent.name}”？停用后其推广链接和登录将无法使用。` : `确定启用“${agent.name}”？`)) return;
    setBusy(true); setError(""); setNotice("");
    try { await api("agent-status", { id: agent.id, status: agent.status === "active" ? "disabled" : "active" }); setNotice("代理状态已更新。"); await load(); }
    catch (cause) { await load(); setError(agentActionError(cause, "状态更新结果未确认，请刷新后核对。")); }
    finally { setBusy(false); }
  }
  async function saveRate(agent: Agent, product: Product | null, rateBps: number | null) {
    const description = rateBps === null ? "恢复商品固定佣金" : `按毛利的 ${rateBps / 100}% 分佣`;
    const products = data?.products ?? [];
    const target = product?.name ?? `全部 ${products.length} 款商品（覆盖原设置）`;
    if (busy || !window.confirm(`确认对「${agent.name}」的「${target}」新订单${description}？`)) return false;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("agent-rate", { id: agent.id, ...(product ? { productKey: product.productKey } : { productKeys: products.map(p => p.productKey) }), rateBps });
      setNotice(`${agent.name} 已${description}，历史订单不变。`);
      return await load();
    } catch (cause) {
      await load();
      setError(agentActionError(cause, "保存结果未确认，请刷新核对代理比例。"));return false;
    } finally { setBusy(false); }
  }
  async function saveRule(productKey: string, amountCents: number) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try { await api("agent-rule", { productKey, amountCents }); setNotice("佣金规则已保存，只影响之后创建的订单。"); await load(); }
    catch (cause) { await load(); setError(agentActionError(cause, "保存结果未确认，请核对当前佣金后再试。")); }
    finally { setBusy(false); }
  }
  async function copy(value: string) {
    setNotice("");setError("");
    try { await navigator.clipboard.writeText(value); setNotice(value.endsWith("/agent/") ? "代理登录入口已复制。" : "推广链接已复制。"); }
    catch { setError("复制失败，请手动选择并复制下方链接。"); }
  }
  const [search, setSearch] = useState("");
  const [filter,setFilter]=useState("");
  const [productQuery,setProductQuery]=useState("");
  const products=(data?.products ?? []).filter(p=>(p.name+" "+p.category).toLowerCase().includes(productQuery.trim().toLowerCase()));
  const agents = data?.agents || [];
  const activeAccounts = [...agents.filter(a=>a.status==="active" && a.hasLogin),
    ...(data?.members??[]).filter(m=>m.status==="active" && m.hasLogin && agents.some(a=>a.id===m.partnerId && a.status==="active"))];
  const childrenOf=(id:string)=>data?.members?.filter(m=>m.partnerId===id)??[];
  const matches=(a:LoginAccount)=>[a.name,a.referralCode,a.applicationEmail??"",partnerMemberships.find(p=>p.id===a.membership?.tier)?.label??""].some(s=>s.toLowerCase().includes(search.trim().toLowerCase()));
  const visibleAgents = agents.filter(agent => (!filter || (filter==="team"?childrenOf(agent.id).length>0:agent.status===filter)) && (matches(agent)||childrenOf(agent.id).some(matches)));
  return <section className="wb-visitors wb-agents" id="agent-management" aria-label="代理管理">
    <WorkspaceView active={view==="commission-review"}><CommissionControls onRefund={()=>void load()}/><RefundedOrders api={api}/></WorkspaceView>
    <WorkspaceView active={view==="payout-review"}><WithdrawalManagement/></WorkspaceView>
    {view==="agent-list" && <>
    <div className="wb-visitor-heading desk-roster-heading"><div><h2 id="agent-heading">代理概览</h2></div><button className="wb-action" type="button" onClick={() => void load()} disabled={busy}>刷新</button></div>
    </>}
    {isDirectory && <DeskFeedback message={notice} error={error} close={()=>{setError("");setNotice("");}}/>}
    {isDirectory && error && <button type="button" className="desk-reset" onClick={()=>void load()}>重新读取代理资料</button>}
    {isDirectory && !data && !error && <p>正在加载代理信息…</p>}
    {data && <>
      <WorkspaceView active={view==="agent-list"}>
      <div className="wb-agent-summary"><div><span>一级代理</span><strong>{agents.length}</strong></div><div><span>二级代理</span><strong>{data.members?.length ?? 0}</strong></div><div><span>一级启用中</span><strong>{agents.filter(a => a.status === "active").length}</strong></div><div><span>代理订单</span><strong>{agents.reduce((sum,a) => sum + (a.orderCount || 0), 0)}</strong></div><div><span>已完成</span><strong>{agents.reduce((sum,a) => sum + (a.completedOrderCount || 0), 0)}</strong></div><div><span>已冲正</span><strong>{agents.reduce((sum,a)=>sum+(a.refundedOrderCount || 0),0)}</strong></div></div>
      {data.smsEnabled && <p className="wb-agent-help">短信登录已开放 · 有效账号已绑定 {activeAccounts.filter(a=>a.phoneBound).length} / {activeAccounts.length}。新账号通过邮件激活，可选绑手机或通行密钥。 <button type="button" className="wb-action" onClick={()=>void copy("https://musetoken.store/agent/")}>复制登录入口</button></p>}
      <p className="wb-agent-help">一级代理最多显示 200 位。已完成笔数不含冲正订单。</p>
      <div className="wb-agent-section-title"><h3 id="agent-list">代理列表 · {visibleAgents.length} 位</h3><button className="wb-primary" type="button" onClick={() => { setCreateOpen(!createOpen); setEmail(""); setError(""); }} disabled={busy}>{createOpen ? "取消创建" : "创建代理"}</button></div>
      {createOpen && <form className="wb-agent-create" onSubmit={create}>
        <label>代理名称<input value={name} onChange={e => setName(e.target.value)} maxLength={80} required autoComplete="off"/></label>
        <label>登录邮箱<input type="email" required autoComplete="off" maxLength={254} placeholder="请填写代理本人邮箱" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <p>创建后自动发送激活链接，无需分配密码。</p>
        <button className="wb-primary" disabled={busy}>{busy ? "处理中…" : "确认创建"}</button>
      </form>}
      {agents.length > 0 && <div className="desk-filter-result">
        <input type="search" className="owner-agent-search" aria-label="搜索代理名称" placeholder="搜索名称、邮箱、账号或合伙人档位" value={search} onChange={e => setSearch(e.target.value)} />
        <select aria-label="一级代理筛选" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">全部一级代理</option><option value="active">启用中</option><option value="disabled">已停用</option><option value="team">有二级团队</option></select>
        {(filter || search) && <button type="button" className="desk-reset" onClick={()=>{setFilter("");setSearch("");}}>清空筛选</button>}
      </div>}
      {agents.length > 0 && !visibleAgents.length && <p role="status">没有匹配的代理</p>}
      {!agents.length ? <p className="wb-agent-help">还没有代理，点击“创建代理”开始。</p> : <div className="wb-agent-list">{visibleAgents.map(agent => {
        const link = `https://musetoken.store/?ref=${encodeURIComponent(agent.referralCode)}`;
        return <article className="wb-agent-card" key={agent.id}><div className="wb-agent-card-heading"><div><strong>{agent.name}</strong>{agent.membership && <span className="paid-tier-badge" data-tier={agent.membership.tier}>{partnerMemberships.find(p=>p.id===agent.membership?.tier)?.label} · {agent.membership.rateBps/100}%</span>}<span className={agent.status === "active" ? "wb-agent-active" : "wb-agent-disabled"}>{agent.status === "active" ? "启用中" : "已停用"}</span></div><div className="wb-agent-card-actions"><button className="wb-action" type="button" disabled={busy} data-toggle={agent.status} onClick={() => void toggle(agent)}>{agent.status === "active" ? "停用代理" : "重新启用"}</button>{deleteButton(agent)}</div></div>
          {agent.membership?.source==="bonus" && <p>{agent.membership.reversed
            ? "满额赠送的原订单已撤销或退款。重新启用前，请核实资格及已付升级款。"
            : "单笔消费超过 ¥100 赠送"}</p>}
          {agent.membership?.source==="free" && <p>限时免费开通</p>}
          {agent.membership?.source==="christmasFree" && <p>圣诞礼物 · ¥0 免费开通</p>}
          {agent.membership?.source==="christmas" && <p>圣诞优惠开通 · 历史付费订单</p>}
          {agent.membership && agent.applicationEmail && <p>开通邮箱　{agent.applicationEmail}</p>}
          <p>归属订单 {agent.orderCount || 0} 笔 · 已完成 {agent.completedOrderCount || 0} 笔 · 已冲正 {agent.refundedOrderCount || 0} 笔</p>{agent.status==="active" ? <><label>推广链接<input readOnly value={link} onFocus={e => e.currentTarget.select()}/></label><div className="wb-agent-card-actions"><button className="wb-action" type="button" onClick={() => void copy(link)}>复制推广链接</button></div></> : <p>登录与推广已暂停，重新启用后可复制链接。</p>}
          <LoginDetails reload={load} account={agent} api={api}/>
          {childrenOf(agent.id).length>0 && <details className="wb-agent-orders" open={!!search.trim()}>
            <summary>二级账号管理 · 共 {childrenOf(agent.id).length} 位</summary>
            {childrenOf(agent.id).filter(m=>matches(agent) || matches(m)).map(m=><div key={m.id}><LoginDetails reload={load} account={m} member api={api}/>{deleteButton(m)}</div>)}
          </details>}
          {!agent.membership && <AgentRate data={data} agent={agent} busy={busy} save={saveRate}/>} <AgentOrders agent={agent} api={api}/></article>;
      })}</div>}
      </WorkspaceView>
      <WorkspaceView active={view==="agent-rules"}>
      <div className="wb-agent-section-title"><h3 id="agent-rules">商品佣金设置</h3><span>未单独设置比例的代理和商品使用以下默认规则</span></div>
      <p className="wb-agent-help">未配置的商品暂按 0 元记录；修改只影响之后的新订单，不会更改历史订单。</p>
      {!data.products?.length && <p className="wb-error" role="alert">无法获取商品列表，请刷新后重试。</p>}
      <input className="owner-agent-search" type="search" aria-label="搜索佣金商品" placeholder="搜索商品名称或分类" value={productQuery} onChange={e=>setProductQuery(e.target.value)}/>
      {productQuery && !products.length && <p role="status">无匹配商品 <button type="button" className="desk-reset" onClick={()=>setProductQuery("")}>清空搜索</button></p>}
      {Array.from(new Set(products.map(p => p.category))).map(category => <div className="wb-agent-category" key={category}><h4>{category}</h4>{products.filter(p => p.category === category).map(product => {
        const rule = data.rules.find(r => r.productKey === product.productKey);
        return <RuleEditor key={`${product.productKey}:${rule?.updatedAt ?? "new"}`} product={product} rule={rule} disabled={busy} save={saveRule}/>;
      })}</div>)}
      </WorkspaceView>
    </>}
  </section>;
}
