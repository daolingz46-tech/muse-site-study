import {createHash, randomInt} from "node:crypto";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createInterface} from "node:readline/promises";
import {Writable} from "node:stream";
import {fileURLToPath} from "node:url";
import {sendAliyunCode} from "../worker/aliyun-sms.ts";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const output=new Writable({write(chunk,encoding,done){done();}});
const rl=createInterface({input:process.stdin,output,terminal:true,historySize:0});
async function ask(prompt) {
  process.stdout.write(prompt+"（输入隐藏，回车确认） ");
  const answer=(await rl.question("")).trim();
  process.stdout.write("\n");
  if (!answer) throw new Error();
  return answer;
}
async function configure() {
  const config=JSON.parse(readFileSync("wrangler.production.json","utf8"));
  const list=JSON.parse(readFileSync("temp/owner-allowlist.json","utf8")).ADMIN_PHONE_HASHES;
  const ids=list.split(",");
  if(config.name!=="muse-store" || new Set(ids).size!==2 || !ids.every(v=>/^[0-9a-f]{64}$/.test(v))) throw new Error();
  console.log("卡密大王 · 阿里云号码认证。请使用仅授权 dypns:SendSmsVerifyCode 的 RAM 用户。");
  console.log("使用带 code 和 min 参数的赠送模板。请勿将密钥、验证码发到聊天窗口。");
  const env={
    ALIYUN_SMS_KEY_ID:await ask("RAM AccessKey ID"),
    ALIYUN_SMS_KEY_SECRET:await ask("RAM AccessKey Secret"),
    ALIYUN_SMS_SIGN:await ask("赠送签名名称，不含括号"),
    ALIYUN_SMS_TEMPLATE:await ask("赠送模板 CODE"),
  };
  const phone="+86"+(await ask("请输入两位店主之一的 11 位手机号")).replace(/^\+86/,"");
  if (!ids.includes(createHash("sha256").update("owner-sms:"+phone).digest("hex"))) {
    console.log("号码不在店主名单内，未发送。");return;
  }
  if(await ask("输入 SEND 发送一条计费测试短信")!=="SEND") return;
  const code=String(randomInt(1000000)).padStart(6,"0");
  const started=Date.now();
  try { await sendAliyunCode(env,phone,code); }
  catch { console.log("发送未确认。请检查服务、余额、RAM 权限、签名和模板。未修改登录设置。");return; }
  if(await ask("短信验证码")!==code || Date.now()-started>300000) {
    console.log("验证码错误或已过期，未修改登录设置。");return;
  }
  if(await ask("输入 ENABLE 将授权写入正式站并启用店主和代理短信登录")!=="ENABLE") return;
  const result=spawnSync(process.execPath,["node_modules/wrangler/bin/wrangler.js","secret","bulk","--config","wrangler.production.json"],{
    input:JSON.stringify({...env,ADMIN_PHONE_HASHES:list,ADMIN_LOGIN_MODE:"sms",AGENT_SMS_ENABLED:"true"}),
    stdio:["pipe","ignore","ignore"],timeout:120000,env:{...process.env,WRANGLER_LOG:"error",WRANGLER_SEND_METRICS:"false"},
  });
  if(result.status!==0){console.log("发布结果未确认，请检查 Cloudflare 登录状态与正式站配置。");return;}
  for(const role of ["admin","agent"]) {
    const url="https://musetoken.store/api/"+role+"/login-mode";
    let ok=false;
    for(let i=0;i<6&&!ok;i++){
      await new Promise(resolve=>setTimeout(resolve,2000));
      ok=await fetch(url,{signal:AbortSignal.timeout(8000)}).then(r=>r.json()).then(v=>v.sms===true).catch(()=>false);
    }
    console.log(role==="admin"?"店主后台":"代理后台",ok?"短信已开启":"暂未确认，请核对线上状态");
  }
}
try {await configure();} catch {console.log("操作中断，请核对本机配置和运行环境。");process.exitCode=1;}
finally{rl.close();}
