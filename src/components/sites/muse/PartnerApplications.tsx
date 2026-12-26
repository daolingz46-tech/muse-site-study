"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Inbox, Mail, RefreshCw, Send, X } from "lucide-react";
import { agentLoginUrl, partnerInstructions } from "@/lib/partner-welcome";
import { DeskFeedback } from "./WorkspaceView";
import "./partner-applications.css";

type Application = {
  id:string; kind:"promotion"|"api"; applicant:string; channel:string; intro:string; email:string;
  status:"pending"|"handled"|"approved"|"rejected"; createdAt:number; reviewedAt:number|null;
  name:string|null; parentName:string|null; referralCode:string|null; mailAt:number|null;
  mailState:"sending"|"sent"|"failed"|null; canResend:number; bound:number;
};
type Queue = {rows:Application[]; parents:{id:string;name:string}[]; more:boolean; sms:boolean};
type Api = (path:string,input?:unknown,timeout?:number)=>Promise<unknown>;
type Result = {mailState?:"failed"|"sent"};
const endpoint="partner-applications";
const filters=[["open","待处理"],["promotion","推广合作"],["api","API 接入"],["all","全部记录"]];
const timestamp = new Intl.DateTimeFormat("zh-CN",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Shanghai"});
const generate=()=>crypto.randomUUID().replaceAll("-","");
function statusText(row:Application) {
  if (row.status==="approved") {
    if (row.bound) return "已绑定手机";
    if (row.mailState==="sent") return "已开通 · 已发送";
    if (row.mailState==="failed") return "已开通 · 发送失败";
    return row.canResend ? "已开通 · 发信待确认" : "已开通 · 发送中";
  }
  return {handled:"已处理",pending:"待审核",rejected:"未通过"}[row.status];
}

function Approval({row,queue,api,close,done}:{row:Application;queue:Queue;api:Api;close:()=>void;done:(result:Result)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const resend=row.status==="approved";
  const [parent,setParent]=useState(queue.parents.length===1 ? queue.parents[0].id : "");
  const [name,setName]=useState(row.applicant || row.intro.slice(0,80));
  const [code,setCode]=useState(()=>row.referralCode || generate());
  const [password,setPassword]=useState(generate);
  const [reveal,setReveal]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog className="pa-dialog" ref={dialog} aria-labelledby="pa-title" onCancel={event=>{
    event.preventDefault();
    if (!busy) close();
  }}>
    <form onSubmit={async event=>{
      event.preventDefault();
      if (busy) return;
      setBusy(true);
      setError("");
      try {
        const input=resend ? {action:"resend",id:row.id,mailAt:row.mailAt,password} :
          {action:"approve",id:row.id,partnerId:parent,name,code,password};
        done(await api(endpoint,input,90000) as Result);
      } catch (e) {
        setError(e instanceof Error ? e.message : "请刷新核对申请状态");
        setBusy(false);
      }
    }}>
      <header><h2 id="pa-title">{resend?"补发登录信息":"开通二级代理"}</h2>
        <button type="button" aria-label="关闭" onClick={close} disabled={busy}><X size={20}/></button>
      </header>
      <p className="pa-email"><Mail size={17}/> {row.email}</p>
      <fieldset disabled={busy}>
        {resend ? <p>将为「{row.name}」重设密码并发送至申请邮箱。旧密码会失效，账号和上级不变。</p> : <>
          <label>代理名称<input autoFocus required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
          <label>所属一级合伙人<select required value={parent} onChange={e=>setParent(e.target.value)}>
            <option value="">请选择上级</option>
            {queue.parents.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
          <small>{queue.parents.length?"归属确定后不能更换。由一级合伙人设置分成并结算。":"当前没有可用的一级合伙人，暂时无法开通。"}</small>
        </>}
        <label>登录账号（代理编号）<span className="pa-control pa-account">
          <input required readOnly={resend} autoCapitalize="none" spellCheck={false} maxLength={32} pattern="[0-9a-f]{32}" aria-label="登录账号（代理编号）" title="32 位数字或小写字母 a 至 f" value={code} onChange={e=>setCode(e.target.value.toLowerCase())}/>
          {!resend && <button type="button" onClick={()=>setCode(generate())}>换一个</button>}
        </span></label>
        <label>初始密码（卡密）<span className="pa-control">
          <input required aria-label="初始密码（卡密）" type={reveal?"text":"password"} autoComplete="new-password" minLength={12} maxLength={256} spellCheck={false} value={password} onChange={e=>setPassword(e.target.value)}/>
          <button type="button" aria-label={reveal?"隐藏密码":"显示密码"} onClick={()=>setReveal(!reveal)}>{reveal?<EyeOff size={17}/>:<Eye size={17}/>}</button>
          <button type="button" onClick={()=>setPassword(generate())}>重新生成</button>
        </span></label>
        <small>可自设 12 至 256 位密码。提交后后台不再显示明文。</small>
      </fieldset>
      <div className="pa-preview">
        <strong>开通邮件</strong>
        <p>收件人会收到上面的代理编号、密码和<a href={agentLoginUrl} target="_blank" rel="noreferrer">代理工作台链接</a>。</p>
        <p>{partnerInstructions(queue.sms)}</p>
      </div>
      {error && <p role="alert">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>取消</button>
        <button className="pa-main" disabled={busy || (!resend && !parent)}><Send size={16}/>{busy?"正在处理…":resend?"重设密码并补发":"开通并发送邮件"}</button>
      </footer>
    </form>
  </dialog>;
}

export function PartnerApplications({api,refreshCounts}:{api:Api;refreshCounts:()=>Promise<void>}) {
  const [queue,setQueue]=useState<Queue|null>(null);
  const [filter,setFilter]=useState("open");
  const [q,setQ]=useState("");
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState<Application|null>(null);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const request=useRef(0);
  const load=useCallback(async()=>{
    const seq=++request.current;
    try {
      const data=await api(endpoint+"?"+new URLSearchParams({filter,q,page:String(page)})) as Queue;
      if (seq!==request.current) return;
      if (page && !data.rows.length) {setPage(p=>p-1);return;}
      setQueue(data);
      setError("");
    } catch(e) {
      if(seq===request.current) setError(e instanceof Error?e.message:"申请读取失败");
    }
  },[api,filter,page,q]);
  useEffect(()=>{
    request.current++;
    const timer=setTimeout(()=>void load(),q?250:0);
    const poll=setInterval(()=>{if(!document.hidden) void load();},30000);
    return ()=>{clearTimeout(timer);clearInterval(poll);};
  },[load,q]);
  function refresh() {
    void load();
    void refreshCounts().catch(()=>{});
  }
  async function archive(row:Application,action:"handle"|"reject") {
    if (busy || !confirm("确认将 "+row.email+" 的申请标为"+(action==="reject"?"未通过":"已处理")+"？此操作不会发送邮件。")) return;
    setBusy(true);
    try {
      await api(endpoint,{id:row.id,action});
      setMessage("已更新申请状态，可在全部记录中查看。");
      refresh();
    } catch(e) { setError(e instanceof Error?e.message:"请刷新核对处理结果"); }
    finally {setBusy(false);}
  }
  return <section className="wb-visitors pa-inbox" aria-label="合伙人申请">
    <header><h2>合伙人申请</h2><button type="button" onClick={refresh}><RefreshCw size={15}/>刷新</button></header>
    <div className="pa-tools">
      <div>{filters.map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>{
        if(filter!==key){setFilter(key);setQueue(null);setPage(0);}
      }}>{label}</button>)}</div>
      <input type="search" aria-label="搜索申请" maxLength={160} placeholder="查姓名、邮箱或渠道简介" value={q}
        onChange={e=>{setQ(e.target.value);setQueue(null);setPage(0);}}/>
    </div>
    {error && <p role="alert">{error}</p>}
    {!queue && !error && <p role="status">正在读取申请…</p>}
    {queue && !queue.rows.length && <div className="pa-empty"><Inbox size={32}/><strong>{q?"没有匹配的申请":filter==="open"?"暂无待处理申请":"暂无申请记录"}</strong></div>}
    {queue?.rows.map(row=><article key={row.id}>
      <div className="pa-info">
        <div className="pa-kind"><strong>{row.kind==="api"?"API 接入":"推广合作"}</strong> · {row.channel} <time>{timestamp.format(row.createdAt)}</time></div>
        <h3>{row.applicant || row.email}</h3>
        {row.applicant && <p>{row.email}</p>}<p>{row.intro}</p>
        {row.referralCode && <p>二级代理　{row.name}　·　上级　{row.parentName}<br/>代理编号　<code>{row.referralCode}</code></p>}
      </div>
      <div className="pa-actions">
        <span data-state={row.mailState||row.status}>{statusText(row)}</span>
        {row.mailAt && <small>最近发信　{timestamp.format(row.mailAt)}</small>}
        <div>
          {row.status==="pending" && <button disabled={busy} onClick={()=>void archive(row,"reject")}>不通过</button>}
          {row.status==="pending" && (row.kind==="api"
            ? <button className="pa-main" disabled={busy} onClick={()=>void archive(row,"handle")}>标为已处理</button>
            : <button className="pa-main" disabled={busy} onClick={()=>setSelected(row)}>审核开通</button>)}
          {!!row.canResend && <button onClick={()=>setSelected(row)}>补发登录邮件</button>}
        </div>
      </div>
    </article>)}
    {queue && (page>0 || queue.more) && <footer>
      <button disabled={!page} onClick={()=>setPage(page-1)}>上一页</button>第 {page+1} 页
      <button disabled={!queue.more} onClick={()=>setPage(page+1)}>下一页</button>
    </footer>}
    {selected && queue && <Approval row={selected} queue={queue} api={api} close={()=>setSelected(null)} done={result=>{
      setMessage(result.mailState==="failed"?"账号已开通，邮件发送未确认。请在待处理中补发。":
        (selected.status==="pending"?"二级代理已开通，邮件已发送至 ":"已重设密码并发送至 ")+selected.email);
      setSelected(null);
      refresh();
    }}/>}
    <DeskFeedback message={message} close={()=>setMessage("")}/>
  </section>;
}
