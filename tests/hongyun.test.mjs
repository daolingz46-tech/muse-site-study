import test from "node:test";
import assert from "node:assert/strict";
import { hongyun } from "../worker/hongyun.ts";

const key = "hyv3_" + "demo".repeat(5);
const response = data => Response.json({ok:true,data});
const id = "demo-" + crypto.randomUUID();

test("hongyun only sends the merchant credential to the designated endpoint", async()=>{
  const result = await hongyun(key,{action:"me"},async(url,init)=>{
    assert.equal(url,"https://hongyunai.pro/api/v3/me");
    assert.equal(init.redirect,"error");
    assert.equal(init.headers.Authorization,"Bearer "+key);
    return response({private:"not for display"});
  });
  assert.equal(result,"鸿运 v3 鉴权通过");
});

test("hongyun checks without exposing cards or customer details",async()=>{
  for(const [status,display] of [["available","可用"],["used","已用"],["invalid","无效"],["processing","处理中"]]){
    const result=await hongyun(key,{action:"check",value:"TEST-OK-0001"},async(url,init)=>{
      assert.ok(url.endsWith("/cards/check"));
      assert.deepEqual(JSON.parse(init.body),{cdk:"TEST-OK-0001"});
      return response({cards:[{status,private:"hidden"}]});
    });
    assert.equal(result,"卡密状态 · "+display);
  }
});

test("hongyun excludes live accounts and real cards from sandbox orders",async()=>{
  let count=0;
  const send=async(url,init)=>{
    count++;
    const input=JSON.parse(init.body);
    assert.equal(input.order_id,id);
    assert.equal(input.overwrite,false);
    assert.equal(input.session.user.email,"test@example.com");
    assert.equal(input.webhook_url,undefined);
    return response({order_id:id,status:"processing",final:false});
  };
  await assert.rejects(hongyun(key,{id,action:"sandbox",value:"real-card"},send));
  await assert.rejects(hongyun(key,{id,action:"orders"},send));
  await assert.rejects(hongyun(key,{id:"../me",action:"lookup"},send));
  for(const value of ["TEST-OK-0001","TEST-FAIL-0001","TEST-VERIFY-0001"]){
    await hongyun(key,{id,action:"sandbox",value,session:{},overwrite:true,webhook_url:"ignored"},send);
  }
  assert.equal(count,3);
});

test("hongyun does not misreport pending, failed or mismatched orders",async()=>{
  const lookup=data=>hongyun(key,{id,action:"lookup"},async()=>response({order_id:id,...data}));
  assert.match(await lookup({status:"verifying",final:false}),/勿重充/);
  assert.match(await lookup({status:"failed",final:true}),/勿重用/);
  assert.match(await lookup({status:"failed",final:true,card_released:true}),/已释放/);
  assert.match(await lookup({status:"succeeded",final:true}),/已成功/);
  await assert.rejects(lookup({status:"succeeded",final:false}));
  await assert.rejects(lookup({status:"succeeded",final:true,order_id:"other"}));
});
