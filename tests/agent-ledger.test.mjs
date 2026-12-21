import { test } from "node:test";
import assert from "node:assert/strict";
import { nextBeijingDay, commissionAvailableAt, payoutDueAt } from "../worker/agent-ledger.ts";
import { catalogEarnings } from "../src/lib/agent-earnings.ts";

test("目录不把未设佣金当作零元，变价或调比例后不显示旧估算",()=>{
  const item={productKey:"sample",priceCents:8000,commissionCents:null};
  assert.equal(catalogEarnings(item,false,[]).reason,"unset");
  assert.equal(catalogEarnings({...item,commissionCents:0},false,[]).cents,0);
  assert.equal(catalogEarnings({...item,commissionCents:9000},false,[]).reason,"review");
  const quote={...item,cents:2300,rule:{mode:"percent",value:5000},source:"quote"};
  const price={...item,rateBps:5000};
  assert.equal(catalogEarnings(price,false,[quote]).cents,2300);
  assert.equal(catalogEarnings({...price,priceCents:7000},false,[quote]),undefined);
  assert.equal(catalogEarnings({...price,rateBps:4000},false,[quote]),undefined);
  const member={...item,commissionCents:5000};
  assert.equal(catalogEarnings(member,true,[quote]),undefined);
  assert.equal(catalogEarnings(member,true,[{...quote,rule:{mode:"fixed",value:5000}}]).cents,2300);
});
test("T+1 uses the next Beijing calendar day, including near midnight and year boundaries", () => {
  assert.equal(new Date(nextBeijingDay(Date.parse("2026-12-31T15:59:59Z"))).toISOString(), "2026-12-31T16:00:00.000Z");
  assert.equal(new Date(payoutDueAt(Date.parse("2026-12-31T16:00:00Z"))).toISOString(), "2027-01-01T16:00:00.000Z");
});
test("commission only settles after both payment and fulfillment", () => {
  assert.equal(commissionAvailableAt(null, 123), null);
  assert.equal(commissionAvailableAt(123, null), null);
  assert.equal(commissionAvailableAt(100, 86400000), nextBeijingDay(86400000));
  assert.throws(() => nextBeijingDay(NaN));
});
