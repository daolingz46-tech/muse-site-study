import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON } from "@simplewebauthn/server";
import { TOTP, Secret } from "otpauth";
import type { D1Database } from "@cloudflare/workers-types";

const rpID = "musetoken.store";
const expectedOrigin = "https://" + rpID;
const encoder = new TextEncoder();
const encode = (a:Uint8Array) => btoa(String.fromCharCode(...a));
const decode = (s:string) => Uint8Array.from(atob(s), c=>c.charCodeAt(0));
const digest = async (v:string) => encode(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(v))));
const generator = (secret:string) => new TOTP({issuer:"卡密大王",label:"店主工作台",secret:Secret.fromBase32(secret)});
type Factor = {sealed:string; recovery:string; lastStep:number};
type Context = {DB:D1Database; ADMIN_FACTOR_KEY?:string};
async function aes(env:Context) {
  if (!env.ADMIN_FACTOR_KEY) throw new Error("missing encryption key");
  return crypto.subtle.importKey("raw",decode(env.ADMIN_FACTOR_KEY),"AES-GCM",false,["encrypt","decrypt"]);
}
export async function seal(env:Context,owner:string,secret:string) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(owner)},await aes(env),encoder.encode(secret));
  return encode(iv)+encode(new Uint8Array(cipher));
}
export async function open(env:Context,owner:string,value:string) {
  const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(value.slice(0,16)),additionalData:encoder.encode(owner)},await aes(env),decode(value.slice(16)));
  return new TextDecoder().decode(raw);
}
async function challenge(db:D1Database,purpose:string,value:string) {
  const id=crypto.randomUUID();
  await db.prepare("INSERT INTO admin_challenges VALUES(?,?,?,?)").bind(id,purpose,value,Date.now()+300000).run();
  return id;
}
async function consume(db:D1Database,id:unknown,purpose:string) {
  const row=await db.prepare("DELETE FROM admin_challenges WHERE id=? AND purpose=? AND expires>? RETURNING value").bind(String(id),purpose,Date.now()).first<{value:string}>();
  if(!row) throw new Error("expired");
  return row.value;
}
function timeStep(secret:string,token:string) {
  const timestamp=Date.now();
  const delta=generator(secret).validate({token,timestamp,window:1});
  return delta===null ? -1 : Math.floor(timestamp/30000)+delta;
}
export async function verifyFactor(env:Context,owner:string,token:string) {
  const row=await env.DB.prepare("SELECT * FROM admin_factors WHERE owner=?").bind(owner).first<Factor>();
  if(!row) return "sms";
  if (/^\d{6}$/.test(token)) {
    const step=timeStep(await open(env,owner,row.sealed),token);
    const used=await env.DB.prepare("UPDATE admin_factors SET lastStep=? WHERE owner=? AND lastStep<? AND sealed=?").bind(step,owner,step,row.sealed).run();
    if(used.meta.changes) return "totp";
  } else if (/^[0-9a-f]{32}$/i.test(token)) {
    const hashes:string[]=JSON.parse(row.recovery);
    const index=hashes.indexOf(await digest(token.toLowerCase()));
    if(index>=0) {
      hashes.splice(index,1);
      const used=await env.DB.prepare("UPDATE admin_factors SET recovery=? WHERE owner=? AND recovery=?").bind(JSON.stringify(hashes),owner,row.recovery).run();
      if(used.meta.changes) return "recovery";
    }
  }
  return null;
}
export async function signInOptions(db:D1Database) {
  const options=await generateAuthenticationOptions({rpID,userVerification:"required",timeout:60000});
  return {options,id:await challenge(db,"login",options.challenge)};
}
export async function signInKey(db:D1Database,input:Record<string,unknown>) {
  const expectedChallenge=await consume(db,input.id,"login");
  const response=input.response as AuthenticationResponseJSON;
  const key=await db.prepare("SELECT * FROM admin_keys WHERE id=?").bind(response.id).first<{owner:string;counter:number;publicKey:string}>();
  if(!key) return null;
  const result=await verifyAuthenticationResponse({response,expectedChallenge,expectedOrigin,expectedRPID:rpID,requireUserVerification:true,
    credential:{id:response.id,counter:key.counter,publicKey:decode(key.publicKey)}});
  if(!result.verified) return null;
  const saved=await db.prepare("UPDATE admin_keys SET counter=? WHERE id=? AND counter=?").bind(result.authenticationInfo.newCounter,response.id,key.counter).run();
  return saved.meta.changes ? key.owner : null;
}
export async function manageFactors(env:Context,session:string,input:Record<string,unknown>) {
  const db=env.DB;
  const device=await db.prepare("SELECT owner,created,method FROM admin_devices WHERE sessionHash=?").bind(session).first<{owner:string;created:number;method:string}>();
  if(!device) return {reauth:true};
  const {owner,created,method}=device;
  const factor=await db.prepare("SELECT recovery FROM admin_factors WHERE owner=?").bind(owner).first<Factor>();
  if(input.action==="status") {
    const keys=await db.prepare("SELECT id,created FROM admin_keys WHERE owner=?").bind(owner).all();
    const devices=await db.prepare("SELECT device,method,created,sessionHash=? AS current FROM admin_devices JOIN sessions ON hash=sessionHash WHERE owner=? AND expiresAt>? ORDER BY created DESC").bind(session,owner,Date.now()).all();
    const history=await db.prepare("SELECT device,method,created FROM admin_login_history WHERE owner=? AND created>? ORDER BY created DESC LIMIT 10").bind(owner,Date.now()-30*86400000).all();
    return {history:history.results,enabled:!!factor,remaining:factor?JSON.parse(factor.recovery).length:0,keys:keys.results,devices:devices.results};
  }
  if(Date.now()-created>300000 || (factor && method==="sms")) return {reauth:true};
  if(input.action==="export") return {ok:true};
  if(input.action==="others") {
    await db.prepare("DELETE FROM sessions WHERE hash IN (SELECT sessionHash FROM admin_devices WHERE owner=? AND sessionHash<>?)").bind(owner,session).run();
    return {ok:true};
  }
  if(input.action==="begin" && (!factor || method==="recovery")) {
    const secret=new Secret({size:20}).base32;
    const codes=Array.from({length:8},()=>crypto.randomUUID().replaceAll("-",""));
    const data={sealed:await seal(env,owner,secret),recovery:JSON.stringify(await Promise.all(codes.map(digest)))};
    return {uri:generator(secret).toString(),secret,codes,id:await challenge(db,"setup:"+session,JSON.stringify(data))};
  }
  if(input.action==="confirm" && (!factor || method==="recovery")) {
    const data=JSON.parse(await consume(db,input.id,"setup:"+session)) as Factor;
    const step=timeStep(await open(env,owner,data.sealed),String(input.token));
    if(step<0) return {invalid:true};
    const write=factor ? db.prepare("UPDATE admin_factors SET sealed=?,lastStep=?,recovery=? WHERE owner=? AND recovery=?").bind(data.sealed,step,data.recovery,owner,factor.recovery)
      : db.prepare("INSERT INTO admin_factors VALUES(?,?,?,?)").bind(owner,data.sealed,step,data.recovery);
    const [updated]=await db.batch([write,db.prepare("DELETE FROM sessions WHERE hash IN (SELECT sessionHash FROM admin_devices WHERE owner=? AND sessionHash<>?) OR hash NOT IN (SELECT sessionHash FROM admin_devices)").bind(owner,session),
      db.prepare("UPDATE admin_devices SET method='totp' WHERE sessionHash=?").bind(session)]);
    if(!updated.meta.changes) return {invalid:true};
    return {ok:true};
  }
  if(!factor) return {invalid:true};
  if(input.action==="register") {
    const options=await generateRegistrationOptions({rpID,rpName:"卡密大王",userID:encoder.encode(owner),userName:"店主 "+owner.slice(0,6),
      authenticatorSelection:{residentKey:"required",userVerification:"required"},attestationType:"none"});
    return {options,id:await challenge(db,"register:"+session,options.challenge)};
  }
  if(input.action==="finish") {
    const result=await verifyRegistrationResponse({response:input.response as RegistrationResponseJSON,
      expectedChallenge:await consume(db,input.id,"register:"+session),expectedOrigin,expectedRPID:rpID,requireUserVerification:true});
    if(!result.verified || !result.registrationInfo) return {invalid:true};
    const key=result.registrationInfo.credential;
    await db.prepare("INSERT INTO admin_keys VALUES(?,?,?,?,?)").bind(key.id,owner,encode(key.publicKey),key.counter,Date.now()).run();
    return {ok:true};
  }
  if(input.action==="remove") {
    await db.prepare("DELETE FROM admin_keys WHERE owner=? AND id=?").bind(owner,String(input.id)).run();
    return {ok:true};
  }
  return {invalid:true};
}
