import test from "node:test";
import assert from "node:assert/strict";
import {createHash, createHmac, randomUUID} from "node:crypto";
import {sendAliyunCode} from "../worker/aliyun-sms.ts";

test("号码认证使用固定主机和 ACS3 签名，拒绝失败回执及境外号码",async t=>{
  const env={ALIYUN_SMS_KEY_ID:"fixture",ALIYUN_SMS_KEY_SECRET:randomUUID(),ALIYUN_SMS_SIGN:"测试 签名",ALIYUN_SMS_TEMPLATE:"fixture"};
  const sha=s=>createHash("sha256").update(s).digest("hex");
  const mock=t.mock.method(globalThis,"fetch",async (url,init)=>{
    const u=new URL(url);
    assert.equal(u.origin,"https://dypnsapi.aliyuncs.com");
    assert.equal(init.method,"POST");
    assert.equal(init.redirect,"manual");
    assert.equal(u.searchParams.get("PhoneNumber"),"1"+"3".repeat(10));
    assert.equal(u.searchParams.get("SignName"),env.ALIYUN_SMS_SIGN);
    assert.deepEqual(JSON.parse(u.searchParams.get("TemplateParam")),{code:"000012",min:"5"});
    assert.ok(!u.search.includes("+"));
    const keys="host;x-acs-action;x-acs-content-sha256;x-acs-date;x-acs-signature-nonce;x-acs-version";
    const headers=keys.split(";").map(k=>k+":"+init.headers[k]).join("\n");
    const canonical="POST\n/\n"+u.search.slice(1)+"\n"+headers+"\n\n"+keys+"\n"+sha("");
    const signature=createHmac("sha256",env.ALIYUN_SMS_KEY_SECRET).update("ACS3-HMAC-SHA256\n"+sha(canonical)).digest("hex");
    assert.equal(init.headers.authorization,"ACS3-HMAC-SHA256 Credential=fixture,SignedHeaders="+keys+",Signature="+signature);
    return Response.json({Code:"OK",Success:true});
  });
  const phone="+861"+"3".repeat(10);
  await sendAliyunCode(env,phone,"000012");
  mock.mock.mockImplementation(async()=>Response.json({Code:"DENIED",Success:false}));
  await assert.rejects(sendAliyunCode(env,phone,"000012"),/sms_rejected/);
  await assert.rejects(sendAliyunCode(env,"+12025550101","000012"),/invalid_sms_input/);
  assert.equal(mock.mock.callCount(),2);
});
