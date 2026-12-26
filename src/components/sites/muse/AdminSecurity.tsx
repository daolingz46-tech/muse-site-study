"use client";
import { useEffect, useState } from "react";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import QRCode from "qrcode";
import "./admin-security.css";

type Api = (path:string,input?:unknown)=>Promise<unknown>;
type State = {history:{device:string;method:string;created:number}[];reauth?:boolean; enabled:boolean; remaining:number; keys:{id:string;created:number}[];devices:{device:string;method:string;created:number;current:number}[]};
type Setup = {id:string;secret:string;codes:string[];uri:string;qr:string};
export async function passkeyLogin(api:Api) {
  const data=await api("passkey",{action:"start"}) as {id:string;options:Parameters<typeof startAuthentication>[0]["optionsJSON"]};
  const response=await startAuthentication({optionsJSON:data.options});
  await api("passkey",{id:data.id,response});
}
export function AdminSecurity({api}:{api:Api}) {
  const [state,setState]=useState<State>();
  const [setup,setSetup]=useState<Setup>();
  const [token,setToken]=useState("");
  const [saved,setSaved]=useState(false);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const reauth="请退出后用本人手机号重新登录，在 5 分钟内完成设置。";
  useEffect(()=>{
    let active=true;
    void api("factors",{action:"status"}).then(data=>{if(active)setState(data as State)}).catch(()=>{if(active)setMessage("无法读取安全设置，请刷新重试。")});
    return ()=>{active=false};
  },[api]);
  async function run(action:string,id?:string) {
    setBusy(true);setMessage("");
    try {
      const data=await api("factors",{action,id,token:action==="confirm"?token:undefined}) as Setup & {reauth?:boolean;options:Parameters<typeof startRegistration>[0]["optionsJSON"]};
      if(data.reauth){setMessage(reauth);return}
      if(action==="begin"){
        setSaved(false);setToken("");
        setSetup({...data,qr:await QRCode.toDataURL(data.uri,{width:210,margin:2})});
        return;
      }
      if(action==="register"){
        const response=await startRegistration({optionsJSON:data.options});
        const result=await api("factors",{action:"finish",id:data.id,response}) as {reauth?:boolean};
        if(result.reauth){setMessage(reauth);return}
      }
      setSetup(undefined);setToken("");
      setState(await api("factors",{action:"status"}) as State);
      setMessage(action==="confirm"?"验证器已启用。请在下一次动态码刷新后登录。":"安全设置已更新");
    } catch {
      if(action==="confirm") setSetup(undefined);
      setMessage("操作取消或验证未通过，请重新开始。");
    } finally {setBusy(false)}
  }
  if(!state || state.reauth)return <p className="wb-error">{message || (state?.reauth?reauth:"正在读取安全设置…")}</p>;
  const methods:Record<string,string>={sms:"短信",totp:"验证器",passkey:"通行密钥",recovery:"恢复码"};
  return <section className="admin-security">
    <h2>安全中心</h2>
    <p>仅管理当前手机号。修改设置需在登录后 5 分钟内完成。</p>
    {message && <p role="status">{message}</p>}
    <fieldset disabled={busy}>
      <legend>验证器 · {state.enabled?"已开启":"未开启"}</legend>
      <p>绑定后，短信登录还需动态码或恢复码。Telegram 快捷入口将转到工作台登录。请先确认小程序已显示动态码输入框。</p>
      {state.enabled && <p>剩余 {state.remaining} 个一次性恢复码。换手机时可用短信和恢复码登录后重新绑定。</p>}
      {(!state.enabled || state.devices.some(d=>d.current && d.method==="recovery")) && !setup &&
        <button className="wb-primary" onClick={()=>void run("begin")}>绑定验证器</button>}
      {setup && <>
        <p>用验证器扫码，或在手机上手动输入下方密钥。不要把二维码、密钥或恢复码发给任何人。</p>
        <div role="img" aria-label="验证器绑定二维码" style={{width:210,height:210,backgroundImage:"url("+setup.qr+")"}}/>
        <code>{setup.secret}</code>
        <h3>一次性恢复码</h3>
        <p>仅显示这一次。请单独保存在密码管理器或安全的离线位置。</p>
        <pre>{setup.codes.join("\n")}</pre>
        <label><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/> 已保存恢复码，确认退出本账号其他设备和所有旧版未识别会话（另一位店主可能需要重新登录）</label>
        <input aria-label="验证器动态码" inputMode="numeric" maxLength={6} placeholder="6 位验证器动态码" value={token} onChange={e=>setToken(e.target.value)}/>
        <button className="wb-primary" disabled={!saved||!/^\d{6}$/.test(token)} onClick={()=>void run("confirm",setup.id)}>验证并启用</button>
        <button className="wb-action" onClick={()=>setSetup(undefined)}>取消</button>
      </>}
    </fieldset>
    {state.enabled && <fieldset disabled={busy}><legend>通行密钥</legend>
      <p>使用设备的人脸、指纹或屏幕锁直接登录。请只在自己的设备上添加。</p>
      {state.keys.map(k=><p key={k.id}>{new Date(k.created).toLocaleString()} <button className="wb-action" onClick={()=>{if(confirm("移除该通行密钥？"))void run("remove",k.id)}}>移除</button></p>)}
      <button className="wb-primary" onClick={()=>void run("register")}>添加通行密钥</button>
    </fieldset>}
    <fieldset disabled={busy}><legend>当前登录设备</legend>
      {state.devices.map((d,i)=><p key={i}>{d.current?"本机 · ":""}{d.device} · {methods[d.method]} · {new Date(d.created).toLocaleString()}</p>)}
      <button className="wb-action" onClick={()=>void run("others")}>退出本账号其他设备</button>
    </fieldset>
    <fieldset><legend>最近登录 · 近 30 天最多显示 10 次</legend>
      {state.history.map((d,i)=><p key={i}>{d.device} · {methods[d.method]} · {new Date(d.created).toLocaleString()}</p>)}
    </fieldset>
  </section>
}
