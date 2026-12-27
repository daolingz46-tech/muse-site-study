"use client";
import {useEffect,useState} from "react";
import {KeyRound,ShieldCheck} from "lucide-react";
import {storeApiUrl} from "./store-api";
import "./agent-access.css";

type Profile={id:string;emailBound?:boolean;totp?:boolean;canTotp?:boolean;keyCount?:number};
type Done=()=>void|Promise<void>;
async function api(input:Record<string,unknown>){
  const res=await fetch(storeApiUrl("/api/agent/access"),{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify(input),signal:AbortSignal.timeout(30000)});
  const result=await res.json();
  if(!res.ok)throw new Error(result.message||"验证失败，请重试");
  return result;
}
function useAction(){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
  async function run(fn:()=>Promise<void>){
    if(busy)return;
    setBusy(true);setMessage("");setError("");
    try{await fn()}catch(e){setError(e instanceof DOMException?"操作已取消或设备不支持，请使用其他方式。":e instanceof Error?e.message:"连接失败，请重试");}
    finally{setBusy(false)}
  }
  return {busy,run,setMessage,feedback:<>{error&&<p className="agent-error" role="alert">{error}</p>}{message&&<p role="status" className="agent-hint">{message}</p>}</>};
}

export function CodeForm({account,payout=false,done}:{account?:Profile;payout?:boolean;done:Done}){
  const action=payout?"payout":account?"bind":"email";
  const totp=payout&&account?.totp, phone=payout&&!totp&&!account?.emailBound;
  const [email,setEmail]=useState(""),[code,setCode]=useState(""),[wait,setWait]=useState(0);
  const [sending,setSending]=useState(false);
  const {busy,run,setMessage,feedback}=useAction();
  useEffect(()=>{if(!wait)return;const id=setTimeout(()=>setWait(w=>w-1),1000);return()=>clearTimeout(id)},[wait]);
  function submit(send:boolean){
    void run(async()=>{
      if(!payout&&!email.trim())throw new Error("请输入邮箱");
      if(send) setSending(true);
      try {await api({action,expectedAgentId:account?.id,email,phone:email,code,send});}
      finally {if(send)setSending(false);}
      if(send){setWait(60);setMessage(!account?"如已开通，请查收邮箱验证码，5 分钟内有效。":"验证码已发送，5 分钟内有效。");}
      else {setCode("");await done()}
    });
  }
  const label=totp?"验证器动态码":phone?"短信验证码":"邮箱验证码";
  return <form className="ax-form" onSubmit={e=>{e.preventDefault();submit(false)}}>
    {(!payout||phone)&&<label>{phone?"已绑定手机号":account?"绑定登录邮箱":"登录邮箱"}
      <input autoComplete={phone?"tel":"email"} type={phone?"tel":"email"} value={email} required placeholder={phone?"请输入本人手机号":"请输入邮箱地址"} onChange={e=>setEmail(e.target.value)}/></label>}
    <label>{label}<span className="ax-line"><input inputMode="numeric" autoComplete="one-time-code" required maxLength={phone||totp?6:8} pattern={phone||totp?"[0-9]{6}":"[0-9]{8}"} value={code} placeholder={phone||totp?"6 位数字":"8 位数字"} onChange={e=>setCode(e.target.value)}/>
    {!totp&&<button type="button" className="agent-secondary" disabled={busy||wait>0} onClick={()=>submit(true)}>{sending?"发送中…":wait?wait+" 秒":"获取验证码"}</button>}</span></label>
    {feedback}
    <button className="agent-primary" disabled={busy}>{sending?"正在请求验证码…":busy?"正在验证…":payout?"确认提现身份":account?"验证并绑定邮箱":"登录工作台"}</button>
  </form>;
}

export function Entry({done,token,dismiss}:{done:Done;token:string;dismiss:()=>void}){
  const {busy,run,feedback}=useAction();
  return <div className="ax-entry">
    {token?<><p className="agent-hint">请确认这是你本人申请的代理账号，激活后将登录该账号。</p>
      <button type="button" disabled={busy} className="agent-primary" onClick={()=>void run(async()=>{await api({action:"activate",token});dismiss();await done()})}>确认激活并登录</button>
      <button className="agent-secondary" disabled={busy} onClick={dismiss}>改用邮箱验证码</button></>:<>
      <button className="agent-secondary" disabled={busy} onClick={()=>void run(async()=>{
        const {startAuthentication}=await import("@simplewebauthn/browser");
        const {id,options}=await api({action:"passkey"});
        const response=await startAuthentication({optionsJSON:options});
        await api({action:"assert",response,id});await done();
      })}><KeyRound size={18}/>使用通行密钥登录</button>
      <CodeForm done={done}/>
      <small>首次使用可直接输入开通邮箱，也可点击邮件里的激活链接。</small></>}
    {feedback}
  </div>;
}

export function AccessSettings({account,done}:{account:Profile;done:Done}){
  const {busy,run,feedback,setMessage}=useAction();
  const [secret,setSecret]=useState(""),[code,setCode]=useState("");
  const request=(action:string,extra={})=>api({action,expectedAgentId:account.id,...extra});
  return <details className="ax-settings">
    <summary><ShieldCheck size={18}/> 登录与安全 · {account.emailBound?"已验证邮箱":"绑定邮箱"} · 通行密钥 {account.keyCount||0}</summary>
    <p>请在登录后 5 分钟内设置。更换设备后可用已验证的邮箱或手机号登录。</p>
    {!account.emailBound&&<CodeForm account={account} done={done}/>}
    <button className="agent-secondary" disabled={busy} onClick={()=>void run(async()=>{
      const {startRegistration}=await import("@simplewebauthn/browser");
      const {options}=await request("register");
      const response=await startRegistration({optionsJSON:options});
      await request("finish",{response});await done();setMessage("已添加通行密钥，下次登录可直接使用。");
    })}><KeyRound size={17}/>添加通行密钥</button>
    {!!account.keyCount&&<button className="agent-secondary" disabled={busy} onClick={()=>void run(async()=>{
      if(!confirm("移除全部代理通行密钥？以后仍可用已验证的邮箱或手机登录。"))return;
      await request("clearKeys");await done();
    })}>移除全部通行密钥</button>}
    {account.canTotp&&<>
      {!account.totp&&!secret&&<button className="agent-secondary" disabled={busy} onClick={()=>void run(async()=>setSecret((await request("totp")).secret))}>为提现启用身份验证器</button>}
      {secret&&<p>在身份验证器内手动添加以下密钥，选择基于时间的 6 位动态码。请安全备份密钥，不要转发。<br/><code>{secret}</code></p>}
      {(secret||account.totp)&&<form className="ax-form" onSubmit={e=>{e.preventDefault();void run(async()=>{
        await request(account.totp?"disable":"confirm",{code});setSecret("");setCode("");await done();
      })}}><label>验证器动态码<input required inputMode="numeric" pattern="[0-9]{6}" value={code} onChange={e=>setCode(e.target.value)}/></label>
        <button className="agent-secondary" disabled={busy}>{account.totp?"关闭提现动态码":"确认启用"}</button></form>}
    </>}
    {feedback}
  </details>;
}
