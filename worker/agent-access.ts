import {generateAuthenticationOptions,generateRegistrationOptions,verifyAuthenticationResponse,verifyRegistrationResponse,type AuthenticationResponseJSON,type RegistrationResponseJSON} from "@simplewebauthn/server";
import {Secret,TOTP} from "otpauth";
import type {D1Database} from "@cloudflare/workers-types";
import { enrollStandard, standardPlan } from "./free-partner";
import { validDeliveryAddress } from "../src/lib/delivery-address";
import {claimStandardBonus,pendingBonus} from "./partner-bonus";
import {seal,open} from "./admin-factors";
import {ApplicationError as Failure} from "./partner-applications";

type Context={DB:D1Database;ADMIN_FACTOR_KEY?:string;GMAIL_SCRIPT_TOKEN?:string;RESEND_API_KEY?:string};
type Input=Record<string,unknown>;
type Mail=(email:string,subject:string,html:string,text:string)=>Promise<void>;
const rpID="musetoken.store", expectedOrigin="https://musetoken.store";
const encode=(s:string)=>new TextEncoder().encode(s);
const digest=async(s:string)=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256",encode(s)))));
const invalid=()=>new Failure(400,"验证未通过或已过期，请重新获取。");
export function address(value:unknown){
  const email=String(value??"").trim().toLowerCase();
  if(email.length>254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) throw new Failure(400,"请输入有效的邮箱地址");
  return email;
}
export async function invite(db:D1Database,id:string,salt:string,email:string,send:Mail){
  const invitation=await prepareInvitation(email,send);
  const result=await db.prepare("UPDATE agent_email SET invitation=?,expires=? WHERE agentId=? AND salt=? AND verified=0 AND email=?")
    .bind(invitation.hash,invitation.expires,id,salt,email).run();
  if(!result.meta.changes)throw invalid();
  await invitation.deliver();
}

export async function prepareInvitation(email:string,send:Mail,bonus=false){
  const token=crypto.randomUUID()+crypto.randomUUID();
  const link=expectedOrigin+"/agent/#activate="+token;
  const note=(bonus?"本次订单实付超过 ¥100，可免费开通标准合伙人。验证邮箱后生效，原订单退款或撤销时赠送资格将暂停。":"")+"链接仅限本人使用，24 小时内有效，激活后自动失效。也可在代理工作台用本邮箱接收验证码登录，无需密码或手机号。若非本人申请，请勿操作。";
  const subject=bonus?"卡密大王 · 免费领取标准合伙人":"卡密大王 · 激活代理工作台";
  const html='<div style="padding:24px;font:16px/1.8 sans-serif;color:#233756"><h2>欢迎加入卡密大王</h2><p><a style="display:inline-block;background:#a82a3d;color:white;border-radius:10px;padding:10px 22px;text-decoration:none" href="'+link+'">立即激活工作台 →</a></p><p>'+note+'</p></div>';
  const text="立即激活工作台："+link+"\n"+note;
  const deliver=()=>send(email,subject,html,text);
  return {hash:await digest(token),expires:Date.now()+86400000,subject,html,text,deliver};
}
async function put(db:D1Database,scope:string,value:string){
  await db.prepare("INSERT OR REPLACE INTO agent_checks(scope,value,expires) VALUES(?,?,?)").bind(scope,value,Date.now()+300000).run();
}
async function take(db:D1Database,scope:string){
  const item=await db.prepare("DELETE FROM agent_checks WHERE scope=? AND expires>? RETURNING value").bind(scope,Date.now()).first<{value:string}>();
  if(!item) throw invalid();
  return item.value;
}
async function otp(env:Context,email:string,scope:string,input:Input,send:Mail){
  const db=env.DB;
  const key=env.ADMIN_FACTOR_KEY||env.GMAIL_SCRIPT_TOKEN||env.RESEND_API_KEY;
  if(!key)throw new Failure(503,"邮件服务未配置");
  const hash=(code:string)=>digest(key+":agent:"+scope+":"+code);
  if(input.send===true){
    const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%100000000).padStart(8,"0");
    const now=Date.now();
    const saved=await db.prepare("INSERT INTO agent_checks(scope,value,expires) VALUES(?,?,?) ON CONFLICT(scope) DO UPDATE SET value=excluded.value,expires=excluded.expires,attempts=0 WHERE expires<=?")
      .bind(scope,await hash(code),now+300000,now+240000).run();
    if(saved.meta.changes){
      const purpose=scope.startsWith("free:")?"免费开通标准合伙人":scope.startsWith("pay:")?"确认提现及收款码":scope.startsWith("bind:")?"绑定登录邮箱":"登录代理工作台";
      const msg=purpose+"，验证码 "+code+"，5 分钟内有效。请勿转发或告知他人。";
      try {
        await send(email,"卡密大王 · "+purpose,"<p>"+msg+"</p>",msg);
      } catch(error) {
        // Only invalidate this failed delivery, never a newer challenge.
        await db.prepare("DELETE FROM agent_checks WHERE scope=? AND value=?").bind(scope,await hash(code)).run();
        throw error;
      }
    }
    return;
  }
  const token=await hash(String(input.code));
  const [,used]=await db.batch([
    db.prepare("UPDATE agent_checks SET attempts=attempts+1 WHERE scope=? AND attempts<6").bind(scope),
    db.prepare("DELETE FROM agent_checks WHERE scope=? AND expires>? AND value=? AND attempts<=5").bind(scope,Date.now(),token)
  ]);
  if(!used.meta.changes)throw invalid();
}
export async function access(env:Context,input:Input,send:Mail,sessionHash:string,signIn:(session:string)=>Response,hash:(s:string)=>Promise<string>,sms:(scope:string)=>Promise<void>,onBonus?:()=>void){
  const db=env.DB,now=Date.now();
  const {action}=input;
  await db.prepare("DELETE FROM agent_checks WHERE expires<=?").bind(now).run();
  async function login(id:string,salt:string){
    const session=await hash(crypto.randomUUID()+crypto.randomUUID());
    const result=await db.prepare("INSERT INTO agent_sessions(hash,agentId,expiresAt,authenticatedAt) SELECT ?,a.id,?,? FROM active_agent_links a JOIN agent_credentials c ON a.id=c.agentId WHERE a.id=? AND c.salt=?")
      .bind(await hash(session),now+28800000,now,id,salt).run();
    if(!result.meta.changes)throw invalid();
    return signIn(session);
  }
  if(action==="free-partner"){
    if(input.planId!==standardPlan.id || standardPlan.priceCents!==0) throw new Failure(400,"请刷新页面核对档位。");
    const email=address(input.email);
    if(!validDeliveryAddress(email))throw new Failure(400,"请填写有效的联系邮箱。");
    const applicant=String(input.applicant??"").trim(), channel=String(input.channel??""), intro=String(input.intro??"").trim();
    if(!applicant || applicant.length>60 || !intro || intro.length>120 || /[\r\n\0]/.test(applicant+intro)
       || !["社群","内容平台","个人网站"].includes(channel))
      throw new Failure(400,"请补全称呼、推广渠道和渠道简介。");
    await otp(env,email,"free:"+await hash(email),input,send);
    if(input.send===true)return {ok:true};
    const {member,salt}=await enrollStandard(db,email,applicant,channel,intro,input.source==="christmas");
    onBonus?.();
    return login(member,salt);
  }
  if(action==="activate"){
    const proof=await digest(String(input.token));
    const row=await db.prepare("UPDATE agent_email SET verified=1,invitation=NULL WHERE invitation=? AND verified=0 AND expires>? AND EXISTS(SELECT 1 FROM agent_credentials c JOIN active_agent_links a ON a.id=c.agentId WHERE c.agentId=agent_email.agentId AND c.salt=agent_email.salt) RETURNING agentId,salt")
      .bind(proof,now).first<{agentId:string;salt:string}>();
    if(row)return login(row.agentId,row.salt);
    const claim=await pendingBonus(db,{invitation:proof});
    const activated=claim && await claimStandardBonus(db,claim,proof);
    if(!activated)throw new Failure(400,"链接已使用或失效，请改用申请邮箱验证码登录。");
    onBonus?.();
    return login(activated.agentId,activated.salt);
  }
  if(action==="email"){
    const email=address(input.email);
    const row=await db.prepare("SELECT e.agentId,e.salt FROM agent_email e JOIN active_agent_links a ON e.agentId=a.id JOIN agent_credentials c ON a.id=c.agentId AND e.salt=c.salt WHERE e.email=?")
      .bind(email).first<{agentId:string;salt:string}>();
    if(!row){
      const claim=await pendingBonus(db,{email});
      if(!claim){if(input.send===true)return {ok:true};throw invalid()}
      await otp(env,email,"bonus:"+claim.orderId,input,send);
      if(input.send===true)return {ok:true};
      const activated=await claimStandardBonus(db,claim);
      if(!activated)throw invalid();
      onBonus?.();
      return login(activated.agentId,activated.salt);
    }
    await otp(env,email,"login:"+row.salt,input,send);
    if(input.send===true)return {ok:true};
    const updated=await db.prepare("UPDATE agent_email SET verified=1,invitation=NULL WHERE agentId=? AND email=? AND salt=?").bind(row.agentId,email,row.salt).run();
    if(!updated.meta.changes)throw invalid();
    return login(row.agentId,row.salt);
  }
  if(action==="passkey"){
    const options=await generateAuthenticationOptions({rpID,userVerification:"required",timeout:60000});
    const id=crypto.randomUUID();
    await put(db,"login-key:"+id,options.challenge);
    return {options,id};
  }
  if(action==="assert"){
    const response=input.response as AuthenticationResponseJSON;
    const key=await db.prepare("SELECT * FROM agent_keys WHERE id=?").bind(String(response?.id)).first<{agentId:string;salt:string;counter:number;publicKey:string}>();
    if(!key)throw invalid();
    const result=await verifyAuthenticationResponse({response,expectedOrigin,expectedRPID:rpID,expectedChallenge:await take(db,"login-key:"+input.id),requireUserVerification:true,
      credential:{id:response.id,publicKey:Uint8Array.from(atob(key.publicKey),c=>c.charCodeAt(0)),counter:key.counter}}).catch(()=>null);
    if(!result?.verified)throw invalid();
    const updated=await db.prepare("UPDATE agent_keys SET counter=? WHERE id=? AND counter=?").bind(result.authenticationInfo.newCounter,response.id,key.counter).run();
    if(!updated.meta.changes)throw invalid();
    return login(key.agentId,key.salt);
  }
  const account=await db.prepare(`SELECT a.id,a.name,c.salt,e.email,p.phoneHash,f.sealed,s.authenticatedAt FROM agent_sessions s
    JOIN active_agent_links a ON a.id=s.agentId JOIN agent_credentials c ON c.agentId=a.id
    LEFT JOIN agent_email e ON e.agentId=a.id AND e.salt=c.salt AND e.verified=1
    LEFT JOIN agent_phones p ON p.agentId=a.id AND p.salt=c.salt
    LEFT JOIN agent_totp f ON f.agentId=a.id AND f.salt=c.salt
    WHERE s.hash=? AND s.expiresAt>? AND a.id=?`).bind(sessionHash,now,String(input.expectedAgentId)).first<{id:string;name:string;salt:string;email:string|null;phoneHash:string|null;sealed:string|null;authenticatedAt:number}>();
  if(!account)throw new Failure(401,"账号已变化，请重新登录");
  const {id,salt,email,phoneHash,sealed}=account;
  const owner="agent:"+id+":"+salt;
  const generator=(secret:string)=>new TOTP({issuer:"卡密大王",label:"代理 "+account.name,secret:Secret.fromBase32(secret)});
  async function step(box:string){
    const delta=generator(await open(env,owner,box)).validate({token:String(input.code),timestamp:now,window:1});
    if(delta===null)throw invalid();
    return Math.floor(now/30000)+delta;
  }
  if(action==="payout"){
    if(sealed){
      const n=await step(sealed);
      if(!(await db.prepare("UPDATE agent_totp SET lastStep=? WHERE agentId=? AND sealed=? AND lastStep<?").bind(n,id,sealed,n).run()).meta.changes)throw invalid();
    }else if(email)await otp(env,email,"pay:"+sessionHash,input,send);
    else if(phoneHash)await sms(phoneHash);
    else throw new Failure(403,"请先绑定邮箱或手机号");
    if(input.send!==true)await db.prepare("UPDATE agent_sessions SET payoutUntil=?,uploadUntil=? WHERE hash=?").bind(now+300000,now+300000,sessionHash).run();
    return {ok:true};
  }
  if(account.authenticatedAt<now-300000)throw new Failure(403,"请退出后重新登录，在 5 分钟内完成设置。");
  if(action==="bind"&&!email){
    const target=address(input.email);
    await otp(env,target,"bind:"+sessionHash+":"+await digest(target),input,send);
    if(input.send!==true){
      const added=await db.prepare("INSERT OR IGNORE INTO agent_email(agentId,salt,email,verified) VALUES(?,?,?,1)").bind(id,salt,target).run();
      if(!added.meta.changes)throw new Failure(409,"邮箱或账号已有绑定，请联系店主。");
    }
    return {ok:true};
  }
  if(!email&&!phoneHash)throw new Failure(403,"请先验证邮箱或手机");
  if(action==="register"){
    const options=await generateRegistrationOptions({rpID,rpName:"卡密大王",userID:encode("agent:"+id),userName:"代理 "+account.name+" · "+id.slice(0,6),attestationType:"none",authenticatorSelection:{residentKey:"required",userVerification:"required"}});
    await put(db,"register:"+sessionHash,options.challenge);
    return {options};
  }
  if(action==="finish"){
    const result=await verifyRegistrationResponse({response:input.response as RegistrationResponseJSON,expectedOrigin,expectedRPID:rpID,requireUserVerification:true,expectedChallenge:await take(db,"register:"+sessionHash)}).catch(()=>null);
    if(!result?.verified||!result.registrationInfo)throw invalid();
    const k=result.registrationInfo.credential;
    await db.prepare("INSERT INTO agent_keys VALUES(?,?,?,?,?)").bind(k.id,id,salt,btoa(String.fromCharCode(...k.publicKey)),k.counter).run();
    return {ok:true};
  }
  if(action==="clearKeys"){
    await db.prepare("DELETE FROM agent_keys WHERE agentId=?").bind(id).run();
    return {ok:true};
  }
  if(action==="totp"&&!sealed&&env.ADMIN_FACTOR_KEY){
    const secret=new Secret({size:20}).base32;
    await put(db,"totp:"+sessionHash,await seal(env,owner,secret));
    return {secret};
  }
  if(action==="confirm"&&!sealed){
    const box=await take(db,"totp:"+sessionHash);
    await db.batch([db.prepare("INSERT INTO agent_totp VALUES(?,?,?,?)").bind(id,salt,box,await step(box)),
      db.prepare("UPDATE agent_sessions SET payoutUntil=0,uploadUntil=0 WHERE agentId=?").bind(id)]);
    return {ok:true};
  }
  if(action==="disable"&&sealed){
    const n=await step(sealed);
    if(!(await db.prepare("DELETE FROM agent_totp WHERE agentId=? AND sealed=? AND lastStep<?").bind(id,sealed,n).run()).meta.changes)throw invalid();
    return {ok:true};
  }
  throw invalid();
}
