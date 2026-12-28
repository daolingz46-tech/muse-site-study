"use client";

import {CodeForm,Entry,AccessSettings} from "./AgentAccess";
import { WorkspaceTools, DeskFeedback, useWorkspaceView, WorkspaceView } from "./WorkspaceView";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import Image from "next/image";
import { qrUrl, type Contact } from "./SupportContact";
import {
  ArrowRight, ArrowUpCircle, Bell, Check, ChevronDown, CircleCheck, Clock3, Copy, Download, Eye, EyeOff,
  FileImage, HandCoins, Link2, LogOut, MessageCircle, ReceiptText, RefreshCw, Search,
  ShieldCheck, Smartphone, Store, Tags, Users, UploadCloud, Wallet, Trash2, PauseCircle, PlayCircle, KeyRound,
} from "lucide-react";
import { catalogEarnings, stockLabels, type StockStatus, type AgentPrice, type EarningsEstimate, type ShareMode } from "@/lib/agent-earnings";
import { partnerMemberships, partnerUpgradePlans } from "@/lib/products";
import { supportQQ } from "./catalog";
import { storeApiUrl } from "./store-api";
import { readWithdrawals, withdrawalKey, recoverWithdrawal, checkLegacyWithdrawal, type Withdrawal, type PendingWithdrawal } from "./withdrawal-recovery";
import "./agent-workbench.css";

type Agent = { pendingUpgradeId?:string; membership?:{tier:string;rateBps:number}; upgradePlans?:{id:string;configured:boolean}[]; emailBound?:boolean;stepUp?:boolean;totp?:boolean;canTotp?:boolean;keyCount?:number;bindingRequired?:boolean; phoneBound?:boolean|number; smsEnabled?:boolean; support?:Contact|null; role?: "partner" | "member" | "agent"; id: string; name: string; referralCode: string };
type AgentOrder = { memberId?:string;amountCents?:number; memberName?:string;memberCents?:number|null;splitMode?:string;splitValue?:number;quantity?:number; code: string; title: string; status: string; createdAt: number; commissionCents: number | null; ruleVersion: number; commissionState: string };
type Balance = { availableCents: number; pendingCents: number; reservedCents: number; paidCents: number; debtCents:number; reserveShortfallCents:number; hasHold:boolean };

const statusNames: Record<string, string> = { pending: "待付款", reported: "待核款", processing: "处理中", complete: "已完成", expired: "已过期", cancelled: "已取消" };

class AgentRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
function errorMessage(cause: unknown): string {
  if (cause instanceof DOMException && cause.name==="TimeoutError") return "连接超时，请刷新核对结果后再试。";
  return cause instanceof AgentRequestError && cause.status === 429 ? "暂时无法处理，请稍后再试。" : cause instanceof TypeError ? "无法连接工作台，请检查网络后重试。" : cause instanceof Error ? cause.message : "操作失败，请稍后重试";
}
async function agentRequest(path: string, body?: object): Promise<unknown> {
  const response = await fetch(storeApiUrl(path), {
    method: body ? "POST" : "GET", credentials: "include", cache: "no-store", signal: AbortSignal.timeout(15000),
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = result && typeof result === "object" && "message" in result && typeof result.message === "string" ? result.message : "请求失败，请稍后重试";
    throw new AgentRequestError(message, response.status);
  }
  return result;
}

function readAgent(value: unknown): Agent {
  if (!value || typeof value !== "object" || !("id" in value) || typeof value.id !== "string" || !("name" in value) || typeof value.name !== "string" || !("referralCode" in value) || typeof value.referralCode !== "string" || !/^[a-f0-9]{32}$/.test(value.referralCode)) throw new Error("代理资料读取失败，请稍后重试");
  const security=value as Agent;
  return {pendingUpgradeId:security.pendingUpgradeId,membership:security.membership,upgradePlans:(value as Agent).upgradePlans,emailBound:security.emailBound,keyCount:security.keyCount,totp:security.totp,canTotp:security.canTotp,stepUp:security.stepUp,bindingRequired:(value as Agent).bindingRequired===true, phoneBound:(value as Agent).phoneBound===true, smsEnabled:(value as Agent).smsEnabled===true, support:(value as Agent).support, role:"role" in value && (value.role==="partner" || value.role==="member")?value.role:"agent", id: value.id, name: value.name, referralCode: value.referralCode };
}
function readOrders(value: unknown, agentId: string): AgentOrder[] {
  if (!value || typeof value !== "object" || !("agentId" in value) || value.agentId !== agentId || !("orders" in value) || !Array.isArray(value.orders)) throw new Error("代理账号状态已变化，请重新登录");
  if (!value.orders.every(order => order && typeof order.code === "string" && typeof order.title === "string" && typeof order.status === "string" && Number.isFinite(order.createdAt) && (order.commissionCents === null || (Number.isSafeInteger(order.commissionCents) && order.commissionCents >= 0)) && Number.isSafeInteger(order.ruleVersion) && order.ruleVersion >= 0 && typeof order.commissionState === "string")) throw new Error("订单数据异常，请联系店主");
  return value.orders as AgentOrder[];
}
function readBalance(value: unknown, agentId: string): Balance {
  if (!value || typeof value !== "object" || !("agentId" in value) || value.agentId !== agentId) throw new Error("余额读取失败，请重新登录");
  const data = value as Record<string, unknown>;
  if (typeof data.hasHold !== "boolean" || !["availableCents", "pendingCents", "reservedCents", "paidCents", "debtCents", "reserveShortfallCents"].every(key => Number.isSafeInteger(data[key]) && Number(data[key]) >= 0)) throw new Error("余额数据异常，请联系店主");
  return data as Balance;
}
function money(cents: number) { return `¥${(cents / 100).toFixed(2)}`; }
function displayDate(value: number) { return new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false }); }
const withdrawalStatus: Record<string, string> = { pending: "待店主审核", approved: "已批准，等待人工打款", paying: "打款处理中", paid: "已打款", rejected: "已拒绝", unknown: "待店主核实" };



function PushGuide() {
  return <details className="agent-push-guide">
    <summary><Smartphone size={16}/>手机推送设置教程 <ChevronDown size={16}/></summary>
    <div className="agent-push-guide-content">
      <section>
        <h2>iPhone / iPad</h2>
        <ol>
          <li>请使用 iOS 或 iPadOS 16.4 及以上版本，在 Safari 打开代理工作台。</li>
          <li>点「分享」，选择「添加到主屏幕」，再从主屏幕打开工作台并登录。</li>
          <li>点「开启手机推送」，允许系统通知。点「测试手机推送」检查是否收到通知。</li>
        </ol>
        <p>若未收到，请检查「设置 → 通知 → 代理工作台」、专注模式和网络。</p>
      </section>
      <section>
        <h2>安卓手机</h2>
        <ol>
          <li>用 Chrome 打开代理工作台并登录。</li>
          <li>点「开启手机推送」，允许系统通知，再点「测试手机推送」。</li>
          <li>如需桌面入口，在浏览器菜单中选择「添加到主屏幕」或「安装应用」。</li>
        </ol>
        <p>若未收到，请检查「设置 → 网站设置 → 通知」、手机通知权限和网络。</p>
      </section>
      <p>只提醒通过你的推广链接产生的新订单。退出账号会关闭当前设备的订阅，下次登录后请重新开启。</p>
    </div>
  </details>;
}

function Promotion({ link }: { link: string }) {
  const [posterStyle, setPosterStyle] = useState<"blue" | "green">("blue");
  const [poster, setPoster] = useState("");
  const [posterFailed, setPosterFailed] = useState(false);
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    let active = true;
    async function makePoster() {
      const qr = document.createElement("canvas");
      await QRCode.toCanvas(qr, link, { width: 460, margin: 3, errorCorrectionLevel: "M" });
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 900;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("缺少画布支持");
      ctx.fillStyle = posterStyle === "blue" ? "#204fc3" : "#12674d";
      ctx.fillRect(0, 0, 720, 900);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.font = "bold 58px sans-serif";
      ctx.fillText("卡密大王", 360, 125);
      ctx.font = "30px sans-serif";
      ctx.fillText("扫码访问专属推广商店", 360, 190);
      ctx.fillRect(110, 245, 500, 500);
      ctx.drawImage(qr, 130, 265);
      ctx.font = "28px sans-serif";
      ctx.fillText("长按保存图片 · 扫码进入", 360, 815);
      if (active) setPoster(canvas.toDataURL("image/png"));
    }
    void makePoster().catch(() => { if (active) setPosterFailed(true); });
    return () => { active = false; };
  }, [link, posterStyle]);
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setFeedback("推广链接已复制"); }
    catch { setFeedback("复制失败，请手动选中推广链接复制"); }
  }
  return <section className="agent-card agent-share" id="agent-share">
    <div>
      <h2><Link2/>推广链接</h2>
      <p className="agent-hint">客户通过专属链接或二维码进店下单，有效订单会记在你名下。自购不分佣，推广人或佣金收款人本人登录下单、使用本人登记邮箱下单均不计佣。直接访问商店按自然流量处理。</p>
      <div className="agent-link-row">
        <input id="agent-link" aria-label="你的推广链接" readOnly value={link} onFocus={event => event.currentTarget.select()}/>
        <button className="agent-primary" type="button" onClick={() => void copyLink()}><Copy/>复制链接</button>
      </div>
      {feedback && <p className="agent-feedback" role="status">{feedback}</p>}
    </div>
    <div className="agent-poster-block">
      {poster && <Image unoptimized className="agent-poster" width={144} height={180} src={poster} alt="你的专属推广二维码"/>}
      <div>
        <h3>推广二维码</h3>
        <div className="agent-poster-buttons">
          {(["blue", "green"] as const).map(style => <button key={style} type="button" className="agent-secondary"
            aria-pressed={posterStyle === style} onClick={() => {
              if (posterStyle !== style) { setPoster(""); setPosterFailed(false); setPosterStyle(style); }
            }}>{style === "blue" ? "蓝色" : "绿色"}</button>)}
        </div>
        {poster ? <a className="agent-secondary" href={poster} download="推广二维码.png"><Download/>保存推广图片</a> :
          <p className="agent-hint">{posterFailed ? "二维码生成失败，请使用推广链接。" : "正在生成图片…"}</p>}
        <p className="agent-hint">手机可长按图片保存</p>
      </div>
    </div>
  </section>;
}

type TeamRule = {memberId:string; productKey:string; mode:"fixed"|"percent"; value:number};
type TeamData = {
  agentId:string;
  members:(Agent & {status:string})[];
  rules:TeamRule[];
  products:Pick<AgentPrice,"name"|"priceCents"|"productKey"|"stockStatus">[];
};

const estimateLabels = {manual:"手动成本",provisional:"暂定成本",quote:"当前报价",stock:"库存单价",history:"历史采购价",fixed:"固定佣金",missing:"暂无法估算"};
const missingLabels = {unset:"未设佣金",upstream:"上级未配置",cost:"待核成本",review:"待核佣金"};

function Availability({state}:{state?:StockStatus}) {
  const status=state && Object.hasOwn(stockLabels,state) ? state : "unknown";
  return <span className="agent-stock" data-stock={status}>{stockLabels[status]}</span>;
}

function useEstimates(agentId:string, enabled:boolean, revision="") {
  const [items,setItems]=useState<EarningsEstimate[]>([]);
  const [status,setStatus]=useState("正在估算…");
  useEffect(()=>{
    if (!enabled) return;
    let active=true, running=false;
    const load=async()=>{
      if (document.hidden || running) return;
      running=true;
      try {
        const result=await agentRequest("/api/agent/estimates?stock=1") as {agentId:string;items:EarningsEstimate[]};
        if (result.agentId!==agentId || !Array.isArray(result.items)) throw new Error();
        if (active) {setItems(result.items);setStatus("暂无法估算");}
      } catch {
        if (active) {setItems([]);setStatus("估算暂不可用");}
      } finally {running=false;}
    };
    void load();
    const timer=setInterval(load,30000);
    document.addEventListener("visibilitychange",load);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",load);};
  },[agentId,enabled,revision]);
  return {items,status};
}

function EarningsRow({pool,share}:{pool:number;share:number}) {
  return <div className="agent-earnings">
    <span>分配前<strong>{money(pool)}</strong></span>
    <span>给二级<strong>{money(share)}</strong></span>
    <span>自己留<strong>{money(pool-share)}</strong></span>
  </div>;
}

function TeamRuleEditor({product:p,rule,busy,submit,preview,saving,justSaved}:{
  saving:boolean;justSaved:boolean;preview:number|null;product:TeamData["products"][number];rule?:TeamRule;
  busy:boolean;submit:(mode:ShareMode,value:number)=>void;
}) {
  const [editing,setEditing]=useState(justSaved);
  const [mode,setMode]=useState<ShareMode>(rule?.mode ?? "fixed");
  const [input,setInput]=useState(rule?String(rule.value/100):"");
  const value=Math.round(Number(input)*100);
  const changed=mode!==(rule?.mode ?? "fixed") || input!== (rule?String(rule.value/100):"");
  const limit=mode==="percent"?10000:p.priceCents;
  const valid=/^\d+(\.\d{1,2})?$/.test(input) && value<=limit;
  const item=<div><strong>{p.name}</strong> <Availability state={p.stockStatus}/><p>售价 {money(p.priceCents)} · {rule?"已设 "+(rule.mode==="fixed"?money(rule.value)+"/件":rule.value/100+"%"):"未设置"}</p></div>;
  if (!editing || preview!==null) {
    return <div className="team-summary">
      {item}
      {preview===null ? <button className="agent-secondary" disabled={busy} onClick={()=>setEditing(true)}>{rule?"修改":"设置"}</button> : <span>待应用 {preview/100}%</span>}
    </div>;
  }
  return <form className="team-rule" onSubmit={e=>{
    e.preventDefault();
    if(valid) submit(mode,value);
  }}>
    <div className="team-item">{item}<button type="button" className="agent-secondary" disabled={busy} onClick={()=>{
      setMode(rule?.mode ?? "fixed");setInput(rule?String(rule.value/100):"");setEditing(false);
    }}>{changed?"取消":"收起"}</button></div>
    <select disabled={busy} aria-label={p.name+"分配方式"} name="mode" value={mode} onChange={e=>{
      setMode(e.target.value as ShareMode);setInput("");
    }}>
      <option value="fixed">固定（元/件）</option><option value="percent">佣金比例（%）</option>
    </select>
    <input disabled={busy} name="value" type="number" min="0" step="0.01" max={limit/100} inputMode="decimal" aria-label={p.name+"分配数值"}
      required value={input} onChange={e=>setInput(e.target.value)}/>
    <button className="agent-secondary" disabled={busy || !valid || !changed} data-saved={!changed && !!rule}>{saving?"保存中…":!changed && rule?"✓ 已保存":"保存"}</button>
    {input && !valid && <p className="agent-warning" role="alert">请输入 0 至 {limit/100} 的数值，最多两位小数。</p>}
  </form>;
}

const teamLogin="https://musetoken.store/agent/";

function SupportSettings({agent}:{agent:Agent}) {
  const [wechat,setWechat]=useState(agent.support?.wechat ?? "");
  const [qq,setQQ]=useState(agent.support?.qq ?? "");
  const [key,setKey]=useState(agent.support?.qrKey);
  const [qr,setQr]=useState<string|null>();
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const preview=qr || (qr===undefined && key ? qrUrl(key) : "");
  async function choose(file:File) {
    setBusy(true);setNotice("");
    try {
      if (file.size>10000000 || !["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error();
      const image=await createImageBitmap(file);
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,720/Math.max(image.width,image.height));
      canvas.width=Math.round(image.width*scale);
      canvas.height=Math.round(image.height*scale);
      const ctx=canvas.getContext("2d")!;
      ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);image.close();
      const url=canvas.toDataURL("image/jpeg",0.9);
      if (url.length>340000 || !url.startsWith("data:image/jpeg;base64,")) throw new Error();
      setQr(url);
    } catch {setNotice("请选择清晰的微信二维码图片，建议先裁剪多余背景。");}
    finally {setBusy(false);}
  }
  return <details className="agent-card support-settings">
    <summary>售后联系方式 · {key || wechat || qq ? "查看与修改" : "点击设置"}</summary>
    <p className="agent-hint">选填。保存后，所填内容会公开在推广页、订单和发货邮件中。全部留空由{agent.role==="member"?"一级代理或店主":"店主"}接待。</p>
    <form onChange={()=>setNotice("")} onSubmit={async e=>{
      e.preventDefault();setBusy(true);setNotice("");
      try {
        const result=await agentRequest("/api/agent/support",{expectedAgentId:agent.id,wechat:wechat.trim(),qq:qq.trim(),qr:qr?.split(",")[1] ?? qr}) as Contact;
        setWechat(result.wechat);setQQ(result.qq);setKey(result.qrKey);setQr(undefined);setNotice("售后联系方式已保存");
      } catch (error) {setNotice(errorMessage(error));}
      finally {setBusy(false);}
    }}>
      <fieldset disabled={busy}>
        <label>微信号<input value={wechat} onChange={e=>setWechat(e.target.value)} maxLength={32} placeholder="选填"/></label>
        <label>QQ 号<input value={qq} onChange={e=>setQQ(e.target.value)} inputMode="numeric" maxLength={12} placeholder="选填"/></label>
        <label>微信二维码（请勿上传收款码）<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
          const file=e.target.files?.[0];if(file) void choose(file);e.target.value="";
        }}/></label>
        {preview && <div><Image unoptimized src={preview} alt="微信二维码预览" width={138} height={138}/>
          <button type="button" className="agent-secondary" onClick={()=>{setQr(null);setNotice("");}}>移除二维码</button></div>}
        <button className="agent-primary">保存联系方式</button>
        {notice && <p role="status">{notice}</p>}
      </fieldset>
    </form>
  </details>;
}

function TeamManager({agentId}:{agentId:string}) {
  const [data,setData]=useState<TeamData|null>(null);
  const [selected,setSelected]=useState("");
  const [creating,setCreating]=useState(false);
  const [search,setSearch]=useState("");
  const [ruleQuery,setRuleQuery]=useState("");
  const [retry,setRetry]=useState(0);
  const confirmRef=useRef<HTMLDialogElement>(null);
  const [removing,setRemoving]=useState(false);
  const [bulk,setBulk]=useState<string|null>(null);

  const [pending,setPending]=useState("");
  const [savedKey,setSavedKey]=useState("");
  const version=useRef(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const read=useCallback(async()=>{
    const result=await agentRequest("/api/agent/team") as TeamData;
    if (result.agentId!==agentId) throw new Error("账号已切换，请刷新");
    return result;
  },[agentId]);
  useEffect(()=>{
    let active=true;
    const start=version.current;
    read().then(result=>{if(active && start===version.current)setData(result);}).catch(e=>{if(active && start===version.current)setError(errorMessage(e));});
    // Refresh stock without replacing unsaved team settings or requesting earnings.
    let loading=false;
    const refresh=async()=>{
      if (document.hidden || loading) return;
      loading=true;
      const revision=version.current;
      try {
        const {products}=await read();
        if(active && revision===version.current) setData(current=>current && {...current,products});
      } catch { /* Keep the last known stock until the next refresh. */ }
      finally {loading=false;}
    };
    const timer=setInterval(refresh,30000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[read,retry]);
  const matches=data?.members.filter(m=>[m.name,m.referralCode].some(v=>v.toLowerCase().includes(search.trim().toLowerCase())));
  const member=matches?.find(m=>m.id===selected) ?? matches?.[0];
  const memberRules=new Map(data?.rules.filter(r=>r.memberId===member?.id).map(r=>[r.productKey,r]));
  const first=memberRules.get(data?.products[0]?.productKey ?? "");
  const uniform=first?.mode==="percent" && data?.products.every(p=>{
    const rule=memberRules.get(p.productKey);
    return rule?.mode==="percent" && rule.value===first.value;
  }) ? String(first.value/100) : "";
  const draft=bulk!==null && bulk!==uniform;
  const preview=draft && /^\d+(\.\d{1,2})?$/.test(bulk) && Number(bulk)<=100 ? Math.round(Number(bulk)*100) : null;
  const counts=new Map<string,number>();
  const keys=new Set(data?.products.map(p=>p.productKey));
  for(const r of data?.rules ?? []) if(keys.has(r.productKey)) counts.set(r.memberId,(counts.get(r.memberId) ?? 0)+1);
  const [issued,setIssued]=useState<{id:string;password:string}|null>(null);
  const password=issued?.id===member?.id?issued?.password:undefined;
  useEffect(()=>{
    if (!issued) return;
    const timer=setTimeout(()=>setIssued(null),300000);
    return ()=>clearTimeout(timer);
  },[issued]);
  async function copy(text:string,message:string) {
    setNotice("");setError("");
    try {await navigator.clipboard.writeText(text);setNotice(message);}
    catch {window.prompt("请手动复制",text);}
  }
  async function save(input:{action:string;[key:string]:unknown},form?:HTMLFormElement,newPassword?:string) {
    if (busy || !data) return;
    setBusy(true); setError(""); setNotice("");setSavedKey("");
    const target=String(input.productKey ?? input.action);
    setPending(target);
    try {
      const result=await agentRequest("/api/agent/team",{...input,expectedAgentId:agentId}) as {
        sent?:boolean;member?:TeamData["members"][number];rules?:TeamRule[];
      };
      version.current++;
      if (input.action==="create") {
        const created=result.member;
        if (!created) throw new Error("创建结果不完整");
        setData({...data,members:[created,...data.members]});
        setIssued(null);
        setSearch("");setRuleQuery("");setSelected(created.id);setCreating(false);form?.reset();
        setNotice("已创建「"+created.name+"」。"+(result.sent?"激活链接已发送至本人邮箱。":"邮件发送未确认，可用开通邮箱验证码登录。"));
      } else if(input.action==="rule"){
        const rules=result.rules;
        if(!rules?.length) throw new Error("未收到分佣结果");
        const updated=new Set(rules.map(r=>r.productKey));
        setData({...data,rules:[...data.rules.filter(r=>r.memberId!==input.memberId || !updated.has(r.productKey)),...rules]});
        setSavedKey(target);
        if(form) {setBulk(null);setRuleQuery("");}
      } else if(input.action==="resetPassword" && member && newPassword){
        setIssued({id:member.id,password:newPassword});
      } else if(input.action==="remove") {
        setIssued(null);setSelected("");setRuleQuery("");setBulk(null);setSearch("");
        setData({...data,members:data.members.filter(m=>m.id!==input.memberId),rules:data.rules.filter(r=>r.memberId!==input.memberId)});
      } else if(input.action==="status"){
        setIssued(null);
        setData({...data,members:data.members.map(m=>m.id===input.memberId?{...m,status:String(input.status)}:m)});
      }
      if(newPassword || input.action==="rule") return;
      const who=member?.name ?? "";
      setNotice(input.action==="remove" ? "已删除「"+who+"」，历史订单和分账已保留。" :
        input.action==="status" ? "已"+(input.status==="active"?"启用":"停用")+"「"+who+"」" : "已保存「"+who+"」的分佣，历史订单不变。");
    } catch(e) {setError(errorMessage(e)+" 如提交结果不明，请先刷新核实。");}
    finally {setBusy(false);setPending("");}
  }
  return <section id="agent-team" className="agent-card team-panel">
    <div className="team-item">
      <h2>二级代理 <small>{data ? data.members.length+" 人" : ""}</small></h2>
      {!!data?.members.length && <button className="agent-primary" disabled={busy} aria-expanded={creating} onClick={()=>{setCreating(!creating);setNotice("");setError("");setBulk(null);setSavedKey("");setIssued(null);}}>{creating?"取消创建":"＋ 新建代理"}</button>}
    </div>
    {!data && !error && <p role="status">正在加载代理列表…</p>}
    {data && (!data.members.length || creating) && <form onSubmit={e=>{
      e.preventDefault();
      const fields=new FormData(e.currentTarget);
      void save({action:"create",name:fields.get("name"),email:fields.get("email")},e.currentTarget);
    }}>
      <input disabled={busy} name="name" aria-label="二级代理名称" placeholder="代理名称" maxLength={80} required/>
      <input disabled={busy} name="email" type="email" aria-label="二级代理邮箱" required maxLength={254} placeholder="本人邮箱 · 用于接收激活链接"/>
      <button className="agent-primary" disabled={busy}>{busy?"正在创建…":"创建二级账号"}</button>
    </form>}
    {!data && error ? <p role="alert" className="agent-error">{error} <button type="button" className="desk-reset" onClick={()=>{setError("");setRetry(v=>v+1);}}>重新加载</button></p> :
      <DeskFeedback error={error} message={notice} close={()=>{setError("");setNotice("");}}/>}
    {data && data.members.length>4 && !creating && <input type="search" disabled={busy} className="member-search" placeholder="搜索名称或账号尾号" aria-label="搜索二级代理" value={search} onChange={e=>{
      setSearch(e.target.value);setRuleQuery("");setSavedKey("");setIssued(null);setBulk(null);setNotice("");setError("");
    }}/>}
    {!!data?.members.length && !member && !creating && <p role="status">未找到匹配的代理 <button className="desk-reset" type="button" onClick={()=>setSearch("")}>显示全部</button></p>}
    {data && member && !creating && <>
      <div className="team-roster" aria-label="二级代理列表">
        {matches?.map(m=>{
          const count=counts.get(m.id) ?? 0;
          return <button key={m.id} disabled={busy} aria-pressed={member.id===m.id} onClick={()=>{
            if (member.id===m.id) return;
            setSelected(m.id);setRuleQuery("");setSavedKey("");setIssued(null);setBulk(null);setNotice("");setError("");
          }}>
            <strong>{m.name}</strong><span className="member-state" data-active={m.status==="active"}>{m.status==="active"?"启用中":"已停用"}</span>
            <small>尾号 {m.referralCode.slice(-4)} · 已设佣金 {count}/{data.products.length} 款</small>
          </button>;
        })}
      </div>
      <div className="team-login">
        <div className="member-heading">
          <div><h3>{member.name}</h3><small>账号尾号 {member.referralCode.slice(-4)} · {member.status==="active"?"登录和推广已启用":"登录和推广已暂停"}</small></div>
          <div className="member-actions">
            <button type="button" className="member-control" data-active={member.status==="active"} disabled={busy} onClick={()=>{
              if (member.status==="active" && !confirm("停用「"+member.name+"」后，登录和推广链接立即失效，之后可以重新启用。确定停用？")) return;
              void save({action:"status",memberId:member.id,status:member.status==="active"?"disabled":"active"});
            }}>{member.status==="active"?<><PauseCircle size={17}/>停用代理</>:<><PlayCircle size={17}/>重新启用</>}</button>
            <button type="button" className="member-remove" disabled={busy} onClick={()=>{setRemoving(true);confirmRef.current?.showModal();}}><Trash2 size={17}/>删除代理</button>
          </div>
        </div>
        <dialog ref={confirmRef} className="member-confirm" onClose={()=>setRemoving(false)} aria-labelledby="remove-title">
          <h3 id="remove-title">确认删除二级代理？</h3>
          <strong>{member.name} · 尾号 {member.referralCode.slice(-4)}</strong>
          <p>账号将从团队移除，无法重新启用。登录和推广链接立即失效，历史订单与分账保留。</p>
          <p>如果只是暂时停止合作，可以选择停用。</p>
          <div className="member-actions">
            <button type="button" className="agent-secondary" onClick={()=>confirmRef.current?.close()}>取消</button>
            <button type="button" className="member-remove" disabled={!removing || busy} onClick={()=>{
              confirmRef.current?.close();
              void save({action:"remove",memberId:member.id,confirmed:true});
            }}><Trash2 size={17}/>确认删除</button>
          </div>
        </dialog>
        {member.status==="active" && <>
        <div className="team-choice">
          <button className="agent-primary" onClick={()=>void copy("https://musetoken.store/?ref="+member.referralCode,"已复制「"+member.name+"」的推广链接")}><Link2 size={16}/>复制推广链接</button>
          <button className="agent-secondary" onClick={()=>void copy("代理后台 "+teamLogin+"\n登录账号 "+member.referralCode+(password?"\n登录密码 "+password:""),"已复制「"+member.name+"」的登录信息")}>
            <Copy size={16}/>{password?"复制后台、账号和密码":"复制后台和账号"}
          </button>
          <button className="agent-secondary" disabled={busy} onClick={()=>{
            if (!confirm("确定为「"+member.name+"」生成新密码？旧密码、已绑定的邮箱、手机、验证器和通行密钥将失效，该代理需要重新登录并绑定。")) return;
            const next=crypto.randomUUID().replaceAll("-","").slice(0,18);
            void save({action:"resetPassword",memberId:member.id,password:next},undefined,next);
          }}><KeyRound size={16}/>重置密码</button>
        </div>
        <p>登录账号　<code>{member.referralCode}</code> · {member.phoneBound ? "手机号已绑定" : "手机号未绑定"}</p>
        {password ? <div className="team-issued">
          <strong>新密码　<code>{password}</code></strong>
          <p>请私下交给本人。5 分钟后、切换代理或刷新后不再显示。</p>
          <button className="agent-secondary" onClick={()=>setIssued(null)}>我已保存，隐藏密码</button>
        </div> : null}
        </>}
      </div>
      <h3>{member.name} · 分佣设置</h3>
      <form className="team-bulk" onSubmit={e=>{
        e.preventDefault();
        if (preview===null || !confirm("确认把「"+member.name+"」当前全部 "+data.products.length+" 款商品改为分给二级 "+preview/100+"% 的佣金？将覆盖原有固定金额和比例，仅影响新订单。")) return;
        void save({action:"rule",memberId:member.id,productKeys:data.products.map(p=>p.productKey),mode:"percent",value:preview},e.currentTarget);
      }}>
        <label>全部商品 · 从我的佣金中分给二级
          <input aria-label="全部商品分佣比例" inputMode="decimal" placeholder="0–100" disabled={busy} value={bulk ?? uniform} onChange={e=>{setBulk(e.target.value);setNotice("");setSavedKey("");}}/> %
        </label>
        <button className="agent-primary" disabled={busy || preview===null || !data.products.length}>{pending==="rule"?"保存中…":"应用到全部 "+data.products.length+" 款"}</button>
        {draft && <button type="button" disabled={busy} className="agent-secondary" onClick={()=>setBulk(null)}>取消</button>}
        {draft ? <small role="status">{preview===null?"请输入 0 到 100，最多两位小数。":"下方为待应用比例。应用后覆盖现有规则，后续新品需另设。"}</small> :
          <small className="team-current" role="status">{uniform ? "✓ 已保存 · 当前全部 "+data.products.length+" 款均为 "+uniform+"%" : memberRules.size ? "按商品单独设置，已保存 "+(counts.get(member.id) ?? 0)+" 款" : "尚未设置分佣"}</small>}
      </form>
      <div className="desk-filter-result">
        <h3>商品分佣设置</h3>
        {data.products.length>4 && <input className="desk-product-search" type="search" aria-label="查找分佣商品" placeholder="查找商品，单独调整分佣" value={ruleQuery} onChange={e=>setRuleQuery(e.target.value)}/>}
      </div>
      {ruleQuery && !data.products.some(p=>p.name.toLowerCase().includes(ruleQuery.trim().toLowerCase())) &&
        <p>没有匹配商品 <button type="button" className="desk-reset" onClick={()=>setRuleQuery("")}>查看全部</button></p>}
      <p className="agent-hint">未设置时佣金全归你。二级佣金由你支付。销售状态每 30 秒刷新。<CostContact/></p>
      {data.products.map(p=>{
        const rule=memberRules.get(p.productKey);
        return <div hidden={!p.name.toLowerCase().includes(ruleQuery.trim().toLowerCase())} key={p.productKey}><TeamRuleEditor key={[member.id,p.productKey,rule?.mode,rule?.value].join(":")} saving={pending===p.productKey} justSaved={savedKey===p.productKey}
          product={p} rule={rule} preview={preview} busy={busy}
          submit={(mode,value)=>void save({action:"rule",memberId:member.id,productKey:p.productKey,mode,value})}/></div>;
      })}
    </>}
  </section>;
}

async function loadAgentDashboard(onOrders?:(agent:Agent,orders:AgentOrder[])=>void) {
  const current=readAgent(await agentRequest("/api/agent/me"));
  if (current.bindingRequired) return {current,nextOrders:[],nextBalance:null,nextWithdrawals:[]};
  const member=current.role==="member";
  // A transient settlement outage must not hide verified orders, or enable
  // withdrawals using an old balance. An expired session still fails closed.
  const unavailable=Symbol("unavailable");
  const finance=async (path:string)=>{
    try { return await agentRequest(path); }
    catch(cause) {
      if (cause instanceof TypeError || (cause instanceof DOMException && cause.name==="TimeoutError")
        || (cause instanceof AgentRequestError && (cause.status===429 || cause.status>=500))) return unavailable;
      throw cause;
    }
  };
  let active=true;
  try {
    const [orders,balance,withdrawals]=await Promise.all([
      agentRequest("/api/agent/orders").then(value=>{
        const rows=readOrders(value,current.id);
        if (active) onOrders?.(current,rows);
        return rows;
      }),
      member?null:finance("/api/agent/balance"),
      member?null:finance("/api/agent/withdrawals"),
    ]);
    const nextBalance=member||balance===unavailable?null:readBalance(balance,current.id);
    const nextWithdrawals=member||withdrawals===unavailable?[]:readWithdrawals(withdrawals,current.id);
    if (balance===unavailable || withdrawals===unavailable)
      return {current,nextOrders:orders,nextBalance:null,nextWithdrawals:[]};
    return {current,nextOrders:orders,nextBalance,nextWithdrawals};
  } finally {
    active=false;
  }
}

function catalogRule(item: AgentPrice, member: boolean) {
  if (member && item.splitBps!=null) return "一级佣金的 "+item.splitBps/100+"%";
  if (!member && item.rateBps!=null) return "毛利的 "+item.rateBps/100+"%";
  if (item.commissionCents==null) return member ? "待一级设置" : "待店主设置";
  return member ? "每件最高 "+money(item.commissionCents) : "每单固定 "+money(item.commissionCents);
}

function AgentCatalog({agent}:{agent:Agent}) {
  const member=agent.role==="member";
  const teamAgent=member || agent.role==="partner";
  const [prices, setPrices] = useState<AgentPrice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [category,setCategory]=useState("");
  const [byIncome,setByIncome]=useState(false);
  const [availability,setAvailability]=useState("");
  const [retry,setRetry]=useState(0);
  const revision=JSON.stringify(prices?.map(p=>[p.productKey,p.priceCents,p.rateBps,p.splitBps,p.commissionCents]));
  const estimates=useEstimates(agent.id,!teamAgent && !!prices,revision+":"+retry);
  useEffect(() => {
    let active = true, running=false;
    const load = async () => {
      if (running || document.hidden) return;
      running=true;
      try {
        const data=await agentRequest("/api/agent/prices") as {agentId:string;items:AgentPrice[]};
        if (data.agentId!==agent.id || !Array.isArray(data.items)) throw new AgentRequestError("代理已切换，请重新登录",401);
        if (active) { setPrices(data.items); setFailed(false); }
      } catch (cause) {
        if(active){
          setFailed(true);
          if(cause instanceof AgentRequestError && [401,403].includes(cause.status)) {setPrices(null);}
        }
      }
      finally {running=false;}
    };
    void load();
    const timer = window.setInterval(load, 10000);
    document.addEventListener("visibilitychange", load);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, [agent.id,retry]);

  const categories=Array.from(new Set(prices?.map(p=>p.category)));
  const currentCategory=categories.includes(category)?category:"";
  const states=new Map(estimates.items.map(p=>[p.productKey,p.stockStatus]));
  const stockOf=(item:AgentPrice)=>item.stockStatus ?? states.get(item.productKey);
  const matchesStock=(item:AgentPrice)=>{
    const state=stockOf(item);
    if(availability==="available") return state==="available";
    if(availability==="soldOut") return state==="soldOut" || state==="paused";
    if(availability==="confirm") return state!=="available" && state!=="soldOut" && state!=="paused";
    return true;
  };
  const rows=(prices ?? []).filter(item=> matchesStock(item) &&
    (!currentCategory || item.category===currentCategory) &&
    [item.category,item.name,...(item.details ?? [])].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ).map(item=>{
    const estimate=teamAgent ? undefined : catalogEarnings(item,member,estimates.items);
    return {item,estimate,net:teamAgent ? item.takeHomeCents : estimate?.cents};
  });
  if (byIncome) rows.sort((a,b)=>(b.net ?? -1)-(a.net ?? -1));

  return <section className="agent-card" id="agent-catalog">
    <div className="agent-card-heading">
      <h2><Tags/>商品佣金 <small>按本人推广 1 件估算</small></h2>
    </div>
    <div className="desk-catalog-note">
      <span>实际佣金以订单结算为准。已售罄或暂停销售的商品请暂停推广。</span>
      {teamAgent ? <CostContact/> : <details><summary>收益怎么算？</summary>
        <p>按毛利分佣时，亏损不计佣金。此处为单件预估，实际按下单时的规则结算。</p>
      </details>}
    </div>
    <div className="catalog-tools">
      <label className="agent-search"><Search/><input type="search" aria-label="搜索推广商品" value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索商品名或分类"/></label>
      <select aria-label="商品分类" value={currentCategory} onChange={e=>setCategory(e.target.value)}>
        <option value="">全部分类</option>
        {categories.map(c=><option key={c}>{c}</option>)}
      </select>
      <select aria-label="销售状态筛选" value={availability} onChange={e=>setAvailability(e.target.value)}>
        <option value="">全部销售状态</option><option value="available">正常销售</option>
        <option value="soldOut">售罄或暂停</option><option value="confirm">状态待确认</option>
      </select>
      <button type="button" className="agent-secondary" aria-pressed={byIncome} onClick={()=>setByIncome(v=>!v)}>收益从高到低</button>
    </div>
    {(query || currentCategory || availability || byIncome) && <div className="desk-filter-result">
      <span>符合条件的商品 {rows.length} 款</span>
      <button className="desk-reset" type="button" onClick={()=>{setQuery("");setCategory("");setAvailability("");setByIncome(false);}}>清空筛选</button>
    </div>}
    {failed && <p className="agent-error" role="alert">商品同步失败，{prices?"当前显示上次同步的价格、规则和金额。":"请稍后重试。"} <button className="desk-reset" type="button" onClick={()=>setRetry(v=>v+1)}>重新加载</button></p>}
    {!prices && !failed && <p role="status">正在读取商品…</p>}
    {prices && estimates.status==="估算暂不可用" && <p className="agent-error" role="alert">收益暂时无法估算。<button className="desk-reset" type="button" onClick={()=>setRetry(v=>v+1)}>重新查询</button></p>}
    {prices && !rows.length && <div className="agent-empty">{!prices.length ? "暂无推广商品" : !teamAgent && availability && !estimates.items.length ? "销售状态更新中，请稍候" : "没有匹配的商品"}</div>}
    {!!rows.length && <table className="catalog-list" aria-label="商品单件佣金">
      <thead><tr>
        <th scope="col">商品</th><th scope="col">售价</th><th scope="col">分佣规则</th>
        <th scope="col">预计到手</th>
      </tr></thead>
      <tbody>{rows.map(({item,estimate,net})=>{
        const missing=teamAgent ? item.pendingReason : estimate?.reason;
        const fallback=teamAgent ? "暂无法估算" : estimates.status;
        const variable=estimate && estimate.source!=="fixed" && estimate.source!=="missing";
        return <tr key={item.productKey}>
          <th scope="row">
            <strong>{item.name}</strong>
            <div className="catalog-meta">
              <span>{item.category}</span>
              <Availability state={stockOf(item)}/>
              {!!item.details?.length && <details><summary>商品说明</summary>{item.details.map(d=><p key={d}>{d}</p>)}</details>}
            </div>
          </th>
          <td className="catalog-price"><small>售价 </small>{money(item.priceCents)}</td>
          <td className="catalog-rule">{catalogRule(item,member)}</td>
          <td className="agent-estimate" data-type={net==null?"missing":net===0?"zero":"amount"}>
            <small className="catalog-mobile-label">预计到手</small>
            <strong>{net!=null ? money(net) : missing ? missingLabels[missing] : fallback}</strong>
            {estimate && net!=null && <small>{variable?"按"+estimateLabels[estimate.source]+"预估":net===0?"本单无收益":"按固定金额"}</small>}
          </td>
        </tr>;
      })}</tbody>
    </table>}
  </section>;
}

function commissionLabel(order: AgentOrder, member:boolean) {
  if (order.commissionState === "refunded") return order.ruleVersion===0 ? "已登记退款 · 无佣金扣回" : "佣金已冲正";
  if (order.commissionState === "hold") return "佣金已冻结";
  if (order.commissionState === "review") return "佣金待店主核查";
  if (order.ruleVersion === 0 || order.commissionState==="unconfigured") return "下单时未配置佣金";
  if (order.commissionState==="awaiting") return "等待核款及交付";
  if (order.commissionCents === null) return "佣金待核实，暂不结算";
  if (member) return "一级应付 "+money(order.commissionCents);
  const stage = order.commissionState === "pending" ? "待结算（T+1）" : order.commissionState === "matured" ? "已到结算日" : "等待核款及交付";
  return stage + " · 佣金 " + money(order.commissionCents);
}

function CostContact() {
  return <span>如需了解商品成本，请联系店主 <CopyCode label="QQ" code={supportQQ}/></span>;
}

function CopyCode({code,label}:{code:string;label:string}){
  const [copied,setCopied]=useState(false);
  useEffect(()=>{
    if(!copied)return;
    const timer=setTimeout(()=>setCopied(false),1800);
    return ()=>clearTimeout(timer);
  },[copied]);
  return <button type="button" className="desk-order-code" aria-label={"复制"+label+" "+code} onClick={async()=>{
    try {await navigator.clipboard.writeText(code);setCopied(true);}
    catch {window.prompt("请复制"+label,code);}
  }}>{copied?<><Check/>已复制</>:<>{label} {code}<Copy/></>}</button>;
}

function OrderHistory({ orders,member,partner }: { orders: AgentOrder[];member:boolean;partner:boolean }) {
  const [channel,setChannel]=useState("");
  const members=new Map(orders.flatMap(o=>o.memberId && o.memberName ? [[o.memberId,o.memberName] as const] : []));
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [limit, setLimit] = useState(8);
  const matches = orders.filter(item =>
    (!channel || (item.memberId ?? "direct")===channel) && (!status || item.status === status) && (item.code + " " + item.title).toLowerCase().includes(query.trim().toLowerCase())
  );
  const settled=matches.filter(o=>o.commissionCents!=null && ["pending","matured"].includes(o.commissionState));
  const pool=settled.reduce((n,o)=>n+(o.commissionCents ?? 0),0);
  const share=settled.reduce((n,o)=>n+(o.memberCents ?? 0),0);
  return <section className="agent-card" id="agent-orders">
    <div className="agent-card-heading">
      <h2><ReceiptText/>最近订单 <small>{matches.length} 笔</small></h2>
      <div className="agent-filters">
        <label className="agent-search"><Search/><input type="search" aria-label="搜索推广订单" placeholder="订单码或商品名称"
          value={query} onChange={event => { setQuery(event.target.value); setLimit(8); }}/></label>
        {partner && <select aria-label="推广来源" value={channel} onChange={e=>{setChannel(e.target.value);setLimit(8);}}>
          <option value="">全部来源</option><option value="direct">本人直推</option>
          {Array.from(members,([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>}
        <select aria-label="订单状态" value={status} onChange={event => { setStatus(event.target.value); setLimit(8); }}>
          <option value="">全部状态</option>
          {Object.entries(statusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    </div>
    <p className="agent-hint">最多显示最近 100 笔订单。{member?"由一级合伙人付款，明细不代表已到账。":"佣金以结算概览中的到账情况为准。"}</p>
    {(query || channel || status) && <button type="button" className="desk-reset" onClick={()=>{setQuery("");setChannel("");setStatus("");setLimit(8);}}>清空筛选</button>}
    {settled.length>0 && <div className="agent-total">
      {!partner ? <><strong>已计佣 {settled.length} 笔 · 合计 {money(pool)}</strong><small>含待结算佣金，已排除冻结、冲正和佣金待核实的订单。</small></> : <>
      <strong>筛选结果中已计佣的 {settled.length} 笔</strong>
      <EarningsRow pool={pool} share={share}/>
      <small>含待结算佣金，已排除冻结、冲正和佣金待核实订单。二级由你自行支付。</small></>}
    </div>}
    {!matches.length ? <div className="agent-empty">{orders.length ? "没有匹配的订单，请调整筛选条件" : "暂无推广订单"}</div> :
      <div className="agent-orders">{matches.slice(0, limit).map((order, index) => <article className="agent-order" key={order.code + "-" + order.createdAt + "-" + index}>
        <div><strong>{order.title}</strong><p><CopyCode label="订单码" code={order.code}/>　{displayDate(order.createdAt)}</p>
          {order.amountCents!=null && <p>{order.quantity} 件　订单金额 {money(order.amountCents)}</p>}
        </div>
        <div className="agent-order-end">
          <span className="agent-status" data-status={order.status}>{statusNames[order.status] || "状态待确认"}</span>
          <span>{commissionLabel(order,member)}</span>
          {order.memberName && <span>二级代理 {order.memberName}</span>}
          {order.splitMode && <span>{order.splitMode==="fixed"?money(order.splitValue ?? 0)+" × "+order.quantity+" 件":"按一级佣金的 "+(order.splitValue ?? 0)/100+"%"}</span>}
          {order.memberName && !order.splitMode && order.commissionState!=="refunded" && <span>下单时未设置二级佣金</span>}
          {partner && !order.memberName && <span>本人直推</span>}
          {partner && order.commissionCents!=null && ["pending","matured"].includes(order.commissionState) &&
            <EarningsRow pool={order.commissionCents} share={order.memberCents ?? 0}/>}
        </div>
      </article>)}</div>}
    {limit < matches.length && <button className="agent-secondary agent-more" type="button" onClick={() => setLimit(limit + 12)}>显示更多订单<ChevronDown/></button>}
  </section>;
}

function BalanceOverview({ balance }: { balance: Balance }) {
  return <section className="agent-card agent-overview" aria-labelledby="agent-balance-heading">
    <div className="agent-card-heading">
      <h2 id="agent-balance-heading"><Wallet/>结算概览</h2>
    </div>
    <div className="agent-balances">
      <div><span><Wallet/>可申请提现</span><strong>{money(balance.availableCents)}</strong></div>
      <div><span><Clock3/>待结算</span><strong>{money(balance.pendingCents)}</strong></div>
      <div><span><HandCoins/>提现处理中</span><strong>{money(balance.reservedCents)}</strong></div>
      <div><span><CircleCheck/>已打款</span><strong>{money(balance.paidCents)}</strong></div>
    </div>
    {!balance.hasHold && (balance.debtCents > 0 || balance.reserveShortfallCents > 0) && <p className="agent-error">佣金调整后{balance.debtCents > 0 ? `存在 ${money(balance.debtCents)} 待抵扣金额` : "提现预留款需要核查"}，请联系店主。</p>}
    {balance.hasHold && <p className="agent-error">佣金正在核查，暂不可申请提现，请联系店主。</p>}
    <p className="agent-hint">订单确认收款并交付后，次日结算。店主批准提现后，次日安排人工打款。均按北京时间计算。</p>
  </section>;
}
function AgentPhoneForm({account, onLogin, onBound, onBusy}: {account?: Agent; onBusy?:(busy:boolean)=>void; onBound?:()=>void; onLogin?: () => Promise<void>}) {
  const [phone,setPhone] = useState("");
  const [code,setCode] = useState("");
  const [password,setPassword] = useState("");
  const [wait,setWait] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  useEffect(() => {
    if (!wait) return;
    const timer = window.setTimeout(() => setWait(wait-1),1000);
    return () => window.clearTimeout(timer);
  },[wait]);
  async function submit(send: boolean) {
    if (busy || !phone.trim() || (send && wait)) return;
    if (!/^(?:\+86)?1[3-9]\d{9}$/.test(phone.replace(/[ -]/g,""))) { setError("请输入有效的中国大陆手机号"); return; }
    setBusy(true); onBusy?.(true); setError(""); setMessage("");
    try {
      const expectedAgentId = account?.id;
      if (send) {
        await agentRequest(account ? "/api/agent/phone-code" : "/api/agent/login-code",{phone,expectedAgentId});
        setWait(60); setMessage(account ? "请在 5 分钟内填写短信验证码。" : "如已绑定该号码，请查收验证码。");
      } else if (account) {
        await agentRequest("/api/agent/bind-phone",{phone,code,password,expectedAgentId});
        onBound?.();
      } else {
        await agentRequest("/api/agent/phone-login",{phone,code});
        await onLogin?.();
      }
    } catch(cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); onBusy?.(false); }
  }
  return <form onSubmit={e=>{e.preventDefault(); void submit(false);}}>
    <p className="agent-hint">{account ? "请用中国大陆手机号。每个号码只能绑定一个账号，绑定后其他设备会退出。" : "已绑定用户请填写中国大陆手机号。首次使用请通过邮箱激活。"}</p>
    <label htmlFor="agent-phone">手机号</label>
    <div className="agent-sms-number">
    <input id="agent-phone" type="tel" autoComplete="tel" maxLength={24} required value={phone} onChange={e=>setPhone(e.target.value)} />
    <button type="button" className="agent-secondary" disabled={busy || wait>0 || !phone.trim()} onClick={()=>void submit(true)}>{wait ? wait+" 秒后重发" : "获取验证码"}</button>
    </div>
    <label htmlFor="agent-otp">短信验证码</label>
    <input id="agent-otp" autoComplete="one-time-code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)} />
    {account && !account.emailBound && <><label htmlFor="agent-confirm-password">当前账号密码</label>
      <input id="agent-confirm-password" type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={e=>setPassword(e.target.value)}/></>}
    {error && <p className="agent-error" role="alert">{error}</p>}
    {message && <p className="agent-notice" role="status">{message}</p>}
    <button className="agent-primary" type="submit" disabled={busy}>{busy ? "处理中…" : account ? "确认绑定" : "登录"}</button>
  </form>;
}

function AgentPhonePrompt({account, onBound, onLogout, busy, error}: {
  account:Agent; onBound:()=>void; onLogout?:()=>void; busy?:boolean; error?:string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending,setPending] = useState(false);
  const [changing,setChanging] = useState(false);
  const required = account.bindingRequired;
  const open = required || changing;
  useEffect(() => {
    const element=dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => element.close();
  },[open]);
  return <>
    {!required && <button type="button" className="agent-secondary agent-phone-settings" onClick={()=>setChanging(true)}>
      <Smartphone size={17}/>{account.phoneBound?"手机号已绑定 · 更换号码":"绑定手机 · 可选"}
    </button>}
    {open && <dialog ref={dialog} aria-labelledby="agent-bind-title" className="agent-login agent-bind-dialog"
      onCancel={event=>{event.preventDefault(); if(!required && !pending) setChanging(false);}}>
      <div className="agent-bind-heading">
        <span className="agent-auth-icon"><Smartphone size={24}/></span>
        <div><h2 id="agent-bind-title">{account.phoneBound ? "更换登录手机号" : "绑定手机号"}</h2>
          <p>{required ? "验证邮箱或手机号，任选一种即可进入。" : "更换后，请使用新号码接收登录验证码。"}</p>
        </div>
      </div>
      {error && <p className="agent-error" role="alert">{error}</p>}
      {required&&<details className="ax-settings"><summary>改用邮箱验证</summary><CodeForm account={account} done={onBound}/></details>}
      {account.smsEnabled ? <AgentPhoneForm account={account} onBusy={setPending} onBound={()=>{
        setChanging(false);
        onBound();
      }}/> : <p role="alert">短信服务暂不可用，请稍后重试。</p>}
      <button type="button" className="agent-secondary agent-bind-exit" disabled={pending || busy}
        onClick={required ? onLogout : ()=>setChanging(false)}>
        {required ? "退出登录" : "取消"}
      </button>
    </dialog>}
  </>;
}

type UpgradeOrder = {
  id:string; planId:string; amountCents:number; status:string; expiresAt:number; stockIssue?:boolean;
  vibePay?: {purchaseUrl?:string; purchaseQrCode?:string; checkFailed?:boolean};
};

function UpgradeQr({payment}:{payment:UpgradeOrder["vibePay"]}) {
  const qr = payment?.purchaseQrCode;
  const direct = qr?.startsWith("https://mobilecodec.alipay.com/") ? qr : "";
  const source = payment?.purchaseUrl || (!direct && qr);
  const [image,setImage] = useState(direct);
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    if (image) return;
    let active = true;
    QRCode.toDataURL(source || "",{width:480,margin:3}).then(url=>{
      if (active) setImage(url);
    }).catch(()=>{if (active) setFailed(true);});
    return ()=>{active=false;};
  },[image,source]);
  if (failed) return <span role="alert">二维码暂时无法显示，请刷新恢复原订单。</span>;
  return image ? <Image unoptimized src={image} width={224} height={224} referrerPolicy="no-referrer"
    onError={()=>image===direct ? setImage("") : setFailed(true)} alt="支付宝升级二维码"/> :
    <span role="status">正在生成付款码…</span>;
}

function PartnerUpgrade({agent,onDone}:{agent:Agent;onDone:()=>Promise<void>}) {
  const [id,setId] = useState(agent.pendingUpgradeId);
  const [order,setOrder] = useState<UpgradeOrder>();
  const [busy,setBusy] = useState("");
  const [error,setError] = useState("");
  const retry = useRef(new Map<string,string>());
  const verify = useRef<()=>void>(()=>{});
  const [verifying,setVerifying]=useState(false);
  const plans = partnerUpgradePlans.filter(plan=>plan.fromTier===agent.membership?.tier && plan.shareBps>agent.membership.rateBps);
  const expired = order && ["expired","cancelled"].includes(order.status);
  const pending = order?.status==="pending";
  const expiresAt = pending ? order.expiresAt : undefined;
  useEffect(()=>{
    if (!expiresAt) return;
    const timer=window.setTimeout(()=>{
      setOrder(previous=>previous?.status==="pending" && previous.expiresAt===expiresAt ?
        {...previous,status:"expired"} : previous);
    },Math.max(0,expiresAt-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[expiresAt]);
  const complete = order?.status==="complete";
  useEffect(()=>{
    if (!id) return;
    let active=true, running=false, timer:number|undefined;
    async function check(force=false) {
      if (!active || document.hidden) return;
      if (force) setVerifying(true);
      if (running) return;
      running=true;
      const started=Date.now();
      window.clearTimeout(timer);
      try {
        const next=await agentRequest("/api/agent/upgrade",{expectedAgentId:agent.id,orderId:id,forceVerify:force}) as UpgradeOrder;
        if (!active || next.id!==id) return;
        setOrder(next);
        setError(next.vibePay?.checkFailed ? "核款稍有延迟，正在重试，请勿重复付款。" : "");
        if (next.status==="complete") {await onDone(); return;}
        if (["expired","cancelled"].includes(next.status)) return;
        const gap=next.vibePay?.checkFailed || next.stockIssue ? 4000 : next.status==="processing" ? 250 : 550;
        timer=window.setTimeout(check,Math.max(100,gap-(Date.now()-started)));
      } catch (cause) {
        if (!active) return;
        setError(errorMessage(cause)+" 将自动重试，请勿重复付款。");
        timer=window.setTimeout(check,5000);
      } finally {running=false;if(active)setVerifying(false);}
    }
    verify.current=()=>void check(true);
    const resume=()=>void check(true);
    window.addEventListener("focus",resume);
    document.addEventListener("visibilitychange",resume);
    void check();
    return ()=>{active=false;window.clearTimeout(timer);window.removeEventListener("focus",resume);document.removeEventListener("visibilitychange",resume);};
  },[id,agent.id,onDone]);
  function returnToOptions() {
    retry.current.clear();
    setVerifying(false);
    setOrder(undefined);
    setId(undefined);
    setError("");
  }

  async function start(plan:typeof partnerUpgradePlans[number]) {
    if (busy || id) return;
    setBusy(plan.id);setError("");
    const requestId=retry.current.get(plan.id) ?? crypto.randomUUID();
    retry.current.set(plan.id,requestId);
    try {
      const result=await agentRequest("/api/agent/upgrade",{
        expectedAgentId:agent.id,planId:plan.id,expectedUnitPriceCents:plan.priceCents,requestId,
      }) as UpgradeOrder;
      if (!result.id || result.planId!==plan.id || result.amountCents!==plan.priceCents) throw Error("未能确认升级订单，请刷新工作台。");
      setOrder(result);setId(result.id);
    } catch (cause) {setError(errorMessage(cause));}
    finally {setBusy("");}
  }
  return <section className="agent-card" id="agent-upgrade">
    <h2><ArrowUpCircle/>升级合伙人</h2>
    <p className="agent-hint">只需补差价。升级后保留原推广链接，新订单按新比例分成。</p>
    {error && <p className="agent-error" role="alert">{error}</p>}
    {id ? <div className="agent-upgrade-pay">
      {order && <strong>{partnerUpgradePlans.find(p=>p.id===order.planId)?.label} · ¥{order.amountCents/100}</strong>}
      {pending && <UpgradeQr payment={order.vibePay}/>}
      <span role="status">{complete ? "已开通，正在更新工作台" : expired ? "订单已失效，请勿继续扫码" :
        order?.stockIssue ? "已收款，升级待店主核查，请勿重复付款" : pending ? "请使用支付宝扫码，付款后自动升级" :
        order?.status==="processing" ? "已收款，正在升级" : "正在核对订单…"}</span>
      {!complete && <div className="agent-upgrade-actions">
        <button type="button" className="agent-secondary" disabled={verifying} onClick={()=>verify.current()}>
          {verifying?"正在核对支付结果…":"我已付款，查询结果"}
        </button>
        <button type="button" className="agent-secondary agent-upgrade-back" onClick={returnToOptions}>
          返回升级选项
        </button>
      </div>}
      {expired && <button type="button" className="agent-primary" onClick={returnToOptions}>重新选择档位</button>}
    </div> : <div className="agent-upgrade-options">{plans.map(plan=>{
      const ready=agent.upgradePlans?.some(item=>item.id===plan.id && item.configured);
      return <article key={plan.id}>
        <h3>{partnerMemberships.find(p=>p.id===plan.toTier)?.label}</h3>
        <p>毛利分成 <strong>{plan.shareBps/100}%</strong> · 永久有效</p>
        <button type="button" className="agent-primary" disabled={!!busy || !ready} onClick={()=>void start(plan)}>
          {!ready ? "暂未开放" : busy===plan.id ? "正在生成付款码…" : "补差 ¥"+plan.priceCents/100+" 升级"}<ArrowRight/>
        </button>
      </article>;
    })}</div>}
  </section>;
}

export function AgentWorkbench() {
  const [smsEnabled,setSmsEnabled] = useState(false);
  const [method,setMethod]=useState("email");
  const [token,setToken]=useState("");
  const [proofUntil,setProofUntil]=useState(0);
  useEffect(()=>{
    const match=location.hash.match(/^#activate=([a-f0-9-]{72})$/);
    if(match){queueMicrotask(()=>setToken(match[1]));history.replaceState(history.state,"",location.pathname+location.search)}
  },[]);
  useEffect(()=>{
    if(!proofUntil)return;
    const timer=setTimeout(()=>setProofUntil(0),Math.max(0,proofUntil-Date.now()));
    return()=>clearTimeout(timer);
  },[proofUntil]);
  useEffect(()=>{
    let active = true;
    let timer: number | undefined;
    async function loadMode() {
      try {
        const mode=await agentRequest("/api/agent/login-mode");
        if (active && mode && typeof mode === "object" && "sms" in mode) setSmsEnabled(mode.sms === true);
      } catch {
        if (active) timer=window.setTimeout(loadMode,10000);
      }
    }
    void loadMode();
    return ()=>{ active=false; window.clearTimeout(timer); };
  },[]);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [orders, setOrders] = useState<AgentOrder[]>([]);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [balance, setBalance] = useState<Balance | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [payoutMethod,setPayoutMethod]=useState<"alipay"|"wechat">("alipay"), [payoutImage,setPayoutImage]=useState<File|null>(null);
  const [pushEndpoint,setPushEndpoint]=useState("");
  const [pushBusy,setPushBusy]=useState(false);
  const [pushMessage,setPushMessage]=useState<{text:string;error:boolean}|null>(null);
  useEffect(()=>{if(!agent || agent.bindingRequired || !("serviceWorker" in navigator))return;let active=true;void navigator.serviceWorker.getRegistration("/agent/").then(r=>r?.pushManager.getSubscription()).then(sub=>{if(active && sub){setPushEndpoint(sub.endpoint);void agentRequest("/api/agent/push-subscribe",{subscription:sub.toJSON()}).catch(()=>{});}});return()=>{active=false;};},[agent]);
  async function enablePush(){
    if(pushBusy)return;setPushBusy(true);setPushMessage(null);
    try {
      if(pushEndpoint && agent?.role!=="member"){await agentRequest("/api/agent/push-test",{endpoint:pushEndpoint});setPushMessage({text:"测试推送已提交，请查看手机通知。",error:false});return;}
      if(window.location.origin!=="https://musetoken.store" || !("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification==="undefined")throw new Error("iPhone 请使用 Safari 添加代理工作台到主屏幕，再从桌面打开并开启通知。");
      const permission=await Notification.requestPermission();if(permission!=="granted")throw new Error("请在手机设置中允许代理工作台发送通知。");
      const data=await agentRequest("/api/agent/push-key") as {publicKey:string};
      const bytes=Uint8Array.from(atob(data.publicKey.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-data.publicKey.length%4)%4)),c=>c.charCodeAt(0));
      const reg=await navigator.serviceWorker.register("/agent/sw.js",{scope:"/agent/"});const sub=await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
      await agentRequest("/api/agent/push-subscribe",{subscription:sub.toJSON()});setPushEndpoint(sub.endpoint);setPushMessage({text:"手机推送已开启，有新代理订单时会提醒。",error:false});
    }catch(cause){setPushMessage({text:errorMessage(cause),error:true});}finally{setPushBusy(false);}
  }
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [pendingWithdrawal, setPendingWithdrawal] = useState<PendingWithdrawal | null>(null);
  const [verifiedMissing, setVerifiedMissing] = useState("");
  const withdrawalInFlight = useRef(false);
  const payoutFile = useRef<HTMLInputElement>(null);

  const [ordersUpdated,setOrdersUpdated]=useState(0);
  const [financeLoading,setFinanceLoading]=useState(false);
  const [stale,setStale]=useState(false);
  const generation=useRef(0);
  const refresh = useCallback(async (keepOnNetworkError=false) => {
    const request=++generation.current;
    try {
      const {current,nextOrders,nextBalance,nextWithdrawals}=await loadAgentDashboard((profile,rows)=>{
        if(request!==generation.current || keepOnNetworkError) return;
        setAgent(profile);setOrders(rows);setOrdersUpdated(Date.now());setStale(false);
        setBalance(null);setWithdrawals([]);setFinanceLoading(profile.role!=="member");
      });
      if(request!==generation.current) return;
      setAgent(current);
      setOrders(nextOrders); setOrdersUpdated(Date.now());
      setBalance(nextBalance); setWithdrawals(nextWithdrawals);
      setPendingWithdrawal(recoverWithdrawal(current.id));setStale(false);
    } catch (cause) {
      if(request!==generation.current) return;
      if(keepOnNetworkError && (cause instanceof TypeError || (cause instanceof DOMException && cause.name==="TimeoutError"))) throw cause;
      setAgent(null); setPayoutImage(null); setWithdrawalAmount(""); setPushMessage(null); setOrders([]); setBalance(null); setWithdrawals([]); setPendingWithdrawal(null); throw cause;
    } finally {
      if(request===generation.current) { setFinanceLoading(false); setLoading(false); }
    }
  }, []);
  useEffect(() => {
    const lifecycle=generation;
    const request=++lifecycle.current;
    void (async () => {
      try {
        const {current,nextOrders,nextBalance,nextWithdrawals}=await loadAgentDashboard((profile,rows)=>{
          if(request!==generation.current) return;
          // Identity and order ownership have both been checked. Keep payment
          // controls unavailable until the matching balance is also verified.
          setAgent(profile);setOrders(rows);setOrdersUpdated(Date.now());
          setFinanceLoading(profile.role!=="member");
        });
        if (request===generation.current) {
          setAgent(current);setOrders(nextOrders);setOrdersUpdated(Date.now());
          setBalance(nextBalance); setWithdrawals(nextWithdrawals); setPendingWithdrawal(recoverWithdrawal(current.id));
        }
      } catch (cause) {
        if (request!==generation.current) return;
        setAgent(null);setOrders([]);setBalance(null);setWithdrawals([]);
        if (!(cause instanceof AgentRequestError && cause.status === 401)) setError(errorMessage(cause));
      } finally { if (request===generation.current) {setLoading(false);setFinanceLoading(false);} }
    })();
    return () => { ++lifecycle.current; };
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      await agentRequest("/api/agent/login", { code: code.trim(), password });
      setPassword("");
      setShowPassword(false);
      await refresh();
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function logout() {
    if (busy) return;
    setBusy(true); setError("");
    try { if(pushEndpoint && !agent?.bindingRequired){await agentRequest("/api/agent/push-unsubscribe",{endpoint:pushEndpoint});const reg=await navigator.serviceWorker.getRegistration("/agent/");const sub=await reg?.pushManager.getSubscription();await sub?.unsubscribe();setPushEndpoint("");} await agentRequest("/api/agent/logout", {}); ++generation.current; setLoading(false); setFinanceLoading(false); setProofUntil(0);setAgent(null); setPayoutImage(null); setWithdrawalAmount(""); setPushMessage(null); setOrders([]); setBalance(null); setWithdrawals([]); setPendingWithdrawal(null); setPassword(""); setNotice(""); }
    catch (cause) {
      if (cause instanceof AgentRequestError && cause.status === 401) { setAgent(null); setPayoutImage(null); setWithdrawalAmount(""); setPushMessage(null); setOrders([]); setBalance(null); setWithdrawals([]); setPendingWithdrawal(null); setPassword(""); setNotice(""); }
      else setError(errorMessage(cause));
    }
    finally { setBusy(false); }
  }
  async function refreshOrders() {
    if (busy) return;
    setBusy(true); setError("");setNotice("");
    try { await refresh(true); setStale(false); setNotice("订单已更新"); }
    catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function submitWithdrawal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agent || !balance || busy || withdrawalInFlight.current) return;
    let attempt = pendingWithdrawal;
    if (attempt && !attempt.payoutCodeId && verifiedMissing !== attempt.requestId) {
      withdrawalInFlight.current = true;
      setBusy(true); setError(""); setNotice("");
      try {
        const response = await agentRequest("/api/agent/withdrawals?requestId=" + encodeURIComponent(attempt.requestId));
        const existing = checkLegacyWithdrawal(response, agent.id, attempt);
        if (!existing) {
          setVerifiedMissing(attempt.requestId);
          setPayoutImage(null);
          setNotice("未查到旧申请，请上传收款码后使用原申请编号重试。");
          return;
        }
        sessionStorage.removeItem(withdrawalKey(agent.id));
        setPendingWithdrawal(null);
        setNotice("已查到旧申请，无需重复提交。状态为" + (withdrawalStatus[existing.status] || "待核实"));
        await refresh(true);
      } catch (cause) { setError(errorMessage(cause)); }
      finally { withdrawalInFlight.current = false; setBusy(false); }
      return;
    }
    if (!attempt?.payoutCodeId) {
      const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(withdrawalAmount.trim());
      if (!match && !attempt) { setError("请输入有效的提现金额，最多保留两位小数。"); return; }
      const amountCents = attempt?.amountCents ?? (Number(match?.[1]) * 100 + Number((match?.[2] || "").padEnd(2, "0")));
      if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > balance.availableCents) { setError("提现金额须大于零且不超过可申请金额。"); return; }
      if (!payoutImage || payoutImage.size > 500000 || !["image/png","image/jpeg"].includes(payoutImage.type)) { setError("请上传 500 KB 以内的 PNG 或 JPG 收款码。"); return; }
      withdrawalInFlight.current=true; setBusy(true); setError("");
      try {
        const form=new FormData();form.set("method",payoutMethod);form.set("image",payoutImage);form.set("expectedAgentId",agent.id);
        const response=await fetch(storeApiUrl("/api/agent/payout-code"),{method:"POST",credentials:"include",cache:"no-store",body:form,signal:AbortSignal.timeout(15000)});
        const result=await response.json() as {id?:string;message?:string};
        if (!response.ok || !result.id) throw new Error(result.message || "收款码上传失败");
        attempt = { requestId: attempt?.requestId ?? crypto.randomUUID(), amountCents, uncertain: false, payoutCodeId:result.id };
      } catch (cause) { setProofUntil(0);setError(errorMessage(cause));return; } finally { withdrawalInFlight.current=false;setBusy(false); }
    }
    const previous = attempt;
    const pending = { ...attempt, uncertain: true };
    try { sessionStorage.setItem(withdrawalKey(agent.id), JSON.stringify(pending)); }
    catch { setError("无法保存本次申请记录，请检查浏览器设置后重试。"); return; }
    setPendingWithdrawal(pending); withdrawalInFlight.current = true; setBusy(true); setError(""); setNotice("");
    let submitted = false;
    try {
      await agentRequest("/api/agent/withdrawals", { amountCents: pending.amountCents, requestId: pending.requestId, expectedAgentId: agent.id, payoutCodeId:pending.payoutCodeId });
      submitted = true;
      sessionStorage.removeItem(withdrawalKey(agent.id)); setPendingWithdrawal(null); setWithdrawalAmount(""); setPayoutImage(null);
      if (payoutFile.current) payoutFile.current.value = "";
      setNotice("提现申请已提交，等待店主审核。");
      await refresh();
    } catch (cause) {
      if (submitted) { setError("申请已提交，但最新记录未能加载，请刷新查看。"); return; }
      const definitiveRejection = !previous.uncertain && cause instanceof AgentRequestError && cause.status >= 400 && cause.status < 500 && cause.status !== 429;
      if (definitiveRejection) { try { sessionStorage.removeItem(withdrawalKey(agent.id)); } catch { /* Ignore storage errors. */ } setPendingWithdrawal(null); setError(errorMessage(cause)); }
      else setError("申请结果暂未确认。请不要重复提交新申请，可使用下方按钮重试同一申请，或联系店主核实。");
    } finally { setProofUntil(0); withdrawalInFlight.current = false; setBusy(false); }
  }


  const upgradeDone = useCallback(async ()=>{
    const current=readAgent(await agentRequest("/api/agent/me"));
    setAgent(previous=>previous?.id===current.id ? current : previous);
    setNotice("已开通"+partnerMemberships.find(p=>p.id===current.membership?.tier)?.label+"，新订单按新比例分成。");
  },[]);
  const canUpgrade=agent?.role==="partner" && partnerUpgradePlans.some(plan=>plan.fromTier===agent.membership?.tier && plan.shareBps>agent.membership.rateBps);
  const pages = ["agent-orders", "agent-share", "agent-catalog"];
  if (agent?.role !== "member") pages.push("agent-settlement");
  if (agent?.role === "partner") pages.push("agent-team");
  if (canUpgrade) pages.push("agent-upgrade");
  const { view, link } = useWorkspaceView(pages);
  const agentId=agent?.id;
  useEffect(()=>{
    if(!agentId || agent?.bindingRequired || busy || loading || view!=="agent-orders") return;
    let active=true, running=false;
    const sync=async()=>{
      if (!active || running || document.hidden || Date.now()-ordersUpdated<15000) return;
      running=true;
      const request=generation.current;
      try {
        const value=await agentRequest("/api/agent/orders");
        if (!active || request!==generation.current) return;
        const rows=readOrders(value,agentId);
        setOrders(rows);setOrdersUpdated(Date.now());setStale(false);
      } catch(cause) {
        if (!active || request!==generation.current) return;
        if(cause instanceof AgentRequestError && [401,403].includes(cause.status)) {
          ++generation.current;setAgent(null);setOrders([]);setBalance(null);setWithdrawals([]);setPendingWithdrawal(null);
          setPayoutImage(null);setWithdrawalAmount("");setProofUntil(0);setError("登录已过期，请重新登录。");
        } else setStale(true);
      } finally {running=false;}
    };
    const timer=window.setInterval(sync,30000);
    const initial=window.setTimeout(sync,0);
    document.addEventListener("visibilitychange",sync);
    window.addEventListener("online",sync);
    return ()=>{active=false;window.clearInterval(timer);window.clearTimeout(initial);document.removeEventListener("visibilitychange",sync);window.removeEventListener("online",sync);};
  },[agentId,agent?.bindingRequired,busy,loading,view,ordersUpdated]);
  if (!agent||token) return <main className="agent-page agent-auth">
    <section className="agent-card agent-login">
      <div className="agent-auth-icon"><ShieldCheck size={29}/></div>
      <span className="agent-brand">卡密大王</span>
      <h1>{token?"激活代理工作台":"登录代理工作台"}</h1>
      {loading ? <p className="agent-hint" role="status">正在连接工作台…</p> : <>
        {!token&&<div className="ax-methods">{[["email","邮箱"],...(smsEnabled?[["phone","手机"]]:[]),["password","账号密码"]].map(([value,label])=><button key={value} type="button" aria-pressed={method===value} disabled={busy} onClick={()=>{setMethod(value);setError("");setPassword("")}}>{label}</button>)}</div>}
        {method==="email"||token?<Entry done={refresh} token={token} dismiss={()=>setToken("")}/>:method==="phone"?<AgentPhoneForm onLogin={refresh}/> : <>
        <p className="agent-hint">已有密码的代理可以继续使用原账号登录。</p>
        <form onSubmit={login}>
          <label htmlFor="agent-code">登录账号（代理编号）</label>
          <input id="agent-code" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={code}
            onChange={event => setCode(event.target.value)} placeholder="输入代理编号" maxLength={32}/>
          <label htmlFor="agent-password">登录密码</label>
          <div className="agent-password-field">
            <input id="agent-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required
              value={password} onChange={event => setPassword(event.target.value)} placeholder="输入登录密码" maxLength={256}/>
            <button type="button" aria-label={showPassword ? "隐藏密码" : "显示密码"} aria-pressed={showPassword}
              onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={19}/> : <Eye size={19}/>}</button>
          </div>
          {error && <p className="agent-error" role="alert">{error}</p>}
          <button type="submit" className="agent-primary" disabled={busy}>{busy ? "正在登录…" : "登录"}<ArrowRight/></button>
        </form></>}
        <PushGuide/>
      </>}
    </section>
  </main>;

  if (agent.bindingRequired) return <main className="agent-page agent-auth">
    <AgentPhonePrompt key={agent.id} account={agent} busy={busy} error={error} onLogout={logout} onBound={()=>{
      setBusy(true);
      setError("");
      void refresh().then(()=>setNotice("验证成功，已进入代理工作台。"))
        .catch(cause=>setError(errorMessage(cause))).finally(()=>setBusy(false));
    }}/>
  </main>;

  return <main className="agent-page">
    <div className="agent-shell">
      <WorkspaceTools/>
      <header className="agent-header">
        <div><span className="agent-brand"><Store size={17}/>卡密大王</span><h1>{agent.role==="member"?"二级代理工作台":"代理工作台"}</h1></div>
        <div className="agent-actions">
          {(view==="agent-orders" || view==="agent-settlement") && <button type="button" className="agent-secondary" disabled={busy} onClick={() => void refreshOrders()}><RefreshCw/>刷新</button>}
          {agent.role!=="member" && <button type="button" className="agent-secondary" disabled={pushBusy} onClick={() => void enablePush()}>
            <Bell/>{pushBusy ? "连接中…" : pushEndpoint ? "测试手机推送" : "开启手机推送"}
          </button>}
          <button type="button" className="agent-secondary" disabled={busy} onClick={() => void logout()}><LogOut/>退出登录</button>
        </div>
      </header>
      <AccessSettings key={"access"+agent.id} account={agent} done={refresh}/>
      {agent.smsEnabled && <AgentPhonePrompt key={agent.id} account={agent} onBound={()=>{
        setAgent(previous=>previous?.id===agent.id ? {...previous,phoneBound:true} : previous);
        setNotice("绑定成功，下次可以用手机号和验证码登录。");
      }}/>}
      <div className="agent-welcome"><strong>你好，{agent.name}{agent.membership && <small> · {partnerMemberships.find(p=>p.id===agent.membership?.tier)?.label} · 永久有效 · 毛利分成 {agent.membership.rateBps/100}%</small>}</strong>{agent.role!=="member" && <PushGuide/>}</div>
      {pushMessage && <p className={pushMessage.error ? "agent-error" : "agent-notice"} role={pushMessage.error ? "alert" : "status"}>{pushMessage.text}</p>}
      <nav className="agent-nav" aria-label="代理工作台快捷入口">
        {canUpgrade && <a className="upgrade-link" {...link("agent-upgrade")}><ArrowUpCircle/>{agent.pendingUpgradeId?"继续付款":"升级合伙人"}</a>}
        <a {...link("agent-share")}><Link2/>推广链接</a>
        <a {...link("agent-orders")}><ReceiptText/>最近订单</a>
        {agent.role!=="member" && <a {...link("agent-settlement")}><HandCoins/>佣金提现</a>}
        {agent.role==="partner" && <a {...link("agent-team")}><Users/>二级代理</a>}
        <a {...link("agent-catalog")}><Tags/>商品佣金</a>
      </nav>
      <DeskFeedback error={error} message={notice} close={()=>{setError("");setNotice("");}}/>
      <WorkspaceView active={view==="agent-share"}>
        <SupportSettings key={agent.id} agent={agent}/>
        <Promotion key={agent.referralCode} link={`https://musetoken.store/?ref=${agent.referralCode}`}/>
      </WorkspaceView>
      {agent.role==="partner" && <WorkspaceView active={view==="agent-team"}>
        <TeamManager key={agent.id} agentId={agent.id}/>
      </WorkspaceView>}
      {canUpgrade && <WorkspaceView active={view==="agent-upgrade"}>
        <PartnerUpgrade key={agent.id+"-"+agent.membership?.tier} agent={agent} onDone={upgradeDone}/>
      </WorkspaceView>}
      <WorkspaceView active={view==="agent-orders"}>
        <div className="agent-synced" data-stale={stale}>
          {stale?"暂时无法同步，保留上次订单":"订单自动更新"}
          {ordersUpdated>0 && <time dateTime={new Date(ordersUpdated).toISOString()}>{new Date(ordersUpdated).toLocaleTimeString("zh-CN",{hour12:false})}</time>}
        </div>
        <OrderHistory key={agent.id} orders={orders} member={agent.role==="member"} partner={agent.role==="partner"}/>
      </WorkspaceView>
      <WorkspaceView active={view==="agent-catalog"}>
        <AgentCatalog key={agent.id} agent={agent}/>
      </WorkspaceView>
      <WorkspaceView active={view==="agent-settlement"}>
      {financeLoading && <p className="agent-hint" role="status">正在核对余额和提现记录…</p>}
      {!financeLoading && !balance && agent.role!=="member" && <p className="agent-error" role="alert">暂时无法核对余额或提现记录，已暂停提现。<button type="button" className="agent-secondary" disabled={busy} onClick={()=>void refreshOrders()}>{busy?"正在核对…":"重新核对"}</button></p>}
      {balance && <BalanceOverview balance={balance}/>}
      {balance && <section className="agent-card" id="agent-settlement">
        <h2><HandCoins/>佣金提现</h2>
        <p className="agent-hint">可申请 {money(balance.availableCents)}，店主审核通过后次日安排人工打款。请确认收款码与所选方式一致。</p>
        <div className="agent-settlement-layout">
          {agent.stepUp&&<div className="ax-settings"><strong>提现身份验证</strong>
            {proofUntil?<p role="status">已验证，请在 5 分钟内上传收款码并提交本次提现。</p>:<CodeForm key={agent.id} account={agent} payout done={()=>setProofUntil(Date.now()+295000)}/>}</div>}
          <form className="agent-withdraw" onSubmit={e=>{if(agent.stepUp&&!proofUntil&&!pendingWithdrawal?.uncertain){e.preventDefault();setError("请先完成提现身份验证");return}void submitWithdrawal(e)}}>
            {pendingWithdrawal ? <p className="agent-error" role="alert">上一笔 {money(pendingWithdrawal.amountCents)} 申请结果尚未确认。请重试同一申请或联系店主核实，避免重复申请。</p> : null}
            {(!pendingWithdrawal || (!pendingWithdrawal.payoutCodeId && verifiedMissing === pendingWithdrawal.requestId)) && <>
              <fieldset className="agent-payout-methods" disabled={busy}>
                <legend>收款方式</legend>
                {(["alipay", "wechat"] as const).map(method => <label className="agent-payout-method" key={method}>
                  <input type="radio" name="payout-method" checked={payoutMethod === method} onChange={() => {
                    setPayoutMethod(method);
                    setPayoutImage(null);
                    if(payoutFile.current) payoutFile.current.value="";
                    setError("");
                  }}/>
                  <span className={`agent-payment-logo ${method}`} aria-hidden="true">{method === "alipay" ? "支" : <MessageCircle size={18}/>}</span>
                  {method === "alipay" ? "支付宝" : "微信"}{method === "alipay" && <small>推荐</small>}
                  {payoutMethod === method && <Check size={15}/>}
                </label>)}
              </fieldset>
              <label className="agent-upload-box">
                {payoutImage ? <FileImage size={23}/> : <UploadCloud size={23}/>}
                <strong>{payoutImage ? "更换收款码" : "上传本人"+(payoutMethod==="alipay"?"支付宝":"微信")+"收款码"}</strong>
                <small>{payoutImage ? payoutImage.name : "PNG 或 JPG，最大 500 KB"}</small>
                <input id="payout-image" ref={payoutFile} type="file" accept="image/png,image/jpeg" disabled={busy}
                  onChange={event => setPayoutImage(event.target.files?.[0] || null)}/>
              </label>
            </>}
            <div className="desk-filter-result">
              <label htmlFor="withdraw-amount">提现金额（元）</label>
              {!pendingWithdrawal && balance.availableCents>0 && <button type="button" className="desk-reset" disabled={busy} onClick={()=>setWithdrawalAmount((balance.availableCents/100).toFixed(2))}>全部填入 {money(balance.availableCents)}</button>}
            </div>
            <div className="agent-link-row">
              <input id="withdraw-amount" type="text" inputMode="decimal" value={pendingWithdrawal ? (pendingWithdrawal.amountCents / 100).toFixed(2) : withdrawalAmount}
                onChange={event => setWithdrawalAmount(event.target.value)} disabled={busy || !!pendingWithdrawal} placeholder="输入提现金额"/>
              <button type="submit" className="agent-primary" disabled={busy || (!pendingWithdrawal && balance.availableCents <= 0)}>
                {busy ? "处理中…" : pendingWithdrawal ? (!pendingWithdrawal.payoutCodeId && verifiedMissing !== pendingWithdrawal.requestId ? "核对旧申请" : "重试同一申请") : "申请提现"}
              </button>
            </div>
          </form>
          <div className="agent-history">
            <h3>提现记录 <small>{withdrawals.length} 笔</small></h3>
            {!withdrawals.length ? <div className="agent-empty">暂无提现申请</div> : <div className="agent-orders">{withdrawals.map(item =>
              <article className="agent-order" key={item.id}>
                <div>
                  <strong>{money(item.amountCents)}</strong>
                  <p>申请时间 {displayDate(item.requestedAt)}</p>
                  {!!item.dueAt && <p>计划打款 {displayDate(item.dueAt)}</p>}
                </div>
                <span className="agent-status" data-status={item.status}>{withdrawalStatus[item.status] || "状态待确认"}</span>
              </article>
            )}</div>}
          </div>
        </div>
      </section>}
      </WorkspaceView>
    </div>
  </main>;
}
