import {test} from "node:test";
import assert from "node:assert/strict";
import {adminRequest} from "../src/components/sites/muse/admin-request.ts";

test("订单读取可恢复，写操作即使丢失响应也只发一次", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Load failed"); });
  for (const path of ["contact-buyer", "update", "confirm-external-delivery", "supplier-deliver"]) {
    fetch.mock.resetCalls();
    await assert.rejects(adminRequest("/",path,{}), /勿重复/);
    assert.equal(fetch.mock.callCount(),1);
  }
  fetch.mock.resetCalls();
  fetch.mock.mockImplementation(async () => Response.json({orders:[]}));
  fetch.mock.mockImplementationOnce(async () => new Response("broken",{status:503}),0);
  assert.deepEqual(await adminRequest("/","orders?page=0"),{orders:[]});
  assert.equal(fetch.mock.callCount(),2);
  fetch.mock.resetCalls();
  fetch.mock.mockImplementation(async () => Response.json({message:"请登录工作台"},{status:401}));
  await assert.rejects(adminRequest("/","orders"),{status:401});
  assert.equal(fetch.mock.callCount(),1);
  fetch.mock.mockImplementation(async () => new Response("<html>gateway</html>"));
  await assert.rejects(adminRequest("/","update",{}),/勿重复/);
});
