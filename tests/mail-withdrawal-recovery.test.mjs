import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {sendCustomerReply} from "../src/components/sites/muse/customer-reply.ts";
import {withdrawalKey, recoverWithdrawal, checkLegacyWithdrawal} from "../src/components/sites/muse/withdrawal-recovery.ts";

function mockStorage(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const records = new Map();
  Object.defineProperty(globalThis, "sessionStorage", {configurable:true, value:{
    getItem: k => records.get(k), setItem: (k,v) => records.set(k,v), removeItem: k => records.delete(k)
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete globalThis.sessionStorage;
  });
  return records;
}

test("旧提现必须核对原申请、代理与金额，未升级接口不能视为无记录", t => {
  const storage = mockStorage(t);
  const old = {requestId:crypto.randomUUID(), amountCents:560, uncertain:true};
  storage.set(withdrawalKey("a"), JSON.stringify(old));
  assert.deepEqual(recoverWithdrawal("a"), old);
  assert.equal(recoverWithdrawal("b"), null);
  const record = {id:"original", amountCents:560, status:"pending", requestedAt:5};
  const lookup = {agentId:"a", requestId:old.requestId, withdrawals:[record]};
  const check = data => checkLegacyWithdrawal(data, "a", old);
  assert.equal(check(lookup), record);
  assert.equal(check({...lookup, withdrawals:[]}), null);
  assert.throws(() => check({agentId:"a", withdrawals:[]}));
  assert.throws(() => check({...lookup, agentId:"b"}));
  assert.throws(() => check({...lookup, requestId:crypto.randomUUID()}));
  assert.throws(() => check({...lookup, withdrawals:[{...record, amountCents:570}]}));
  assert.throws(() => check({...lookup, withdrawals:[record,record]}));
});

test("客户回复超时后保留请求编号，同一草稿重试不重复发送", async t => {
  const storage = mockStorage(t);
  const draft = {id:"order",messageId:"original",message:"draft-content"};
  const calls = [];
  const send = async (path,payload,timeout) => {
    assert.equal(path,"customer-reply");
    assert.ok(timeout>20000);
    calls.push(payload.requestId);
    if (calls.length===1) throw new Error("timeout");
  };
  await assert.rejects(sendCustomerReply(send,draft), /timeout/);
  assert.ok(!JSON.stringify([...storage]).includes(draft.message));
  await sendCustomerReply(send,{...draft,message:"different"});
  await sendCustomerReply(send,draft);
  assert.equal(calls[0],calls[2]);
  assert.notEqual(calls[0],calls[1]);
  assert.equal(storage.size,0);
});

test("邮件桥接仅允许一个匹配的真实邮箱，隐藏未发草稿并拒绝重复回复", () => {
  const email="buyer@example.com", other="other@example.net";
  let target=email, sent=0;
  const items=new Map();
  const msg={
    isDraft:()=>false, getFrom:()=>email, getReplyTo:()=>target, getTo:()=>other,
    getSubject:()=>"", getPlainBody:()=>"", getDate:()=>new Date(), getId:()=>"m1", reply:()=>sent++
  };
  const draft={...msg,isDraft:()=>true};
  const scope=vm.createContext({
    GmailApp:{search:()=>[{getId:()=>"t",getMessages:()=>[msg,draft]}],getMessageById:id=>id==="m1"?msg:draft},
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    CacheService:{getScriptCache:()=>({get:k=>items.get(k),put:(k,v)=>items.set(k,v)})}
  });
  vm.runInContext(readFileSync(new URL("../email-notifier-gas/Code.gs",import.meta.url),"utf8"),scope);
  scope.json_=v=>v;
  const input={email,messageId:"m1",id:crypto.randomUUID(),text:"hello"};
  for (target of ['"'+email+'" <'+other+'>', email+", "+other, other+" <"+email+">",email+"\r\n"+other]) {
    const list=scope.customerThreads_({email}).messages;
    assert.equal(list.length,1);
    assert.equal(list[0].canReply,false);
    assert.equal(scope.customerReply_(input).ok,false);
  }
  target='"Buyer, Example" <'+email+'>';
  assert.equal(scope.customerReply_({...input,messageId:"draft"}).ok,false);
  assert.ok(scope.customerReply_(input).ok);
  assert.ok(scope.customerReply_(input).duplicate);
  assert.equal(sent,1);
});
