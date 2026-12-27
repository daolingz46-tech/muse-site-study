import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { businessDay, profitDays, profitQuery, reviewFilter, reviewRange } from "../worker/daily-profit.ts";

const start = Date.parse("2026-12-28T00:00:00+08:00");
const dayMs = 86400000;

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE business_orders(id TEXT PRIMARY KEY, paidAt INTEGER, amountCents INTEGER, status TEXT);
    CREATE TABLE order_procurement_cost(orderId TEXT PRIMARY KEY, costCents INTEGER, source TEXT);
    CREATE TABLE agent_order_commissions(orderId TEXT PRIMARY KEY, commissionCents INTEGER, ruleVersion INTEGER);
    CREATE TABLE commission_controls(orderId TEXT PRIMARY KEY, state TEXT);
  `);
  function add(id, amount, cost, commission, {offset=0, status="complete", state, source="manual", rule=1}={}) {
    db.prepare("INSERT INTO business_orders VALUES (?,?,?,?)").run(id,start+offset,amount,status);
    if (cost !== undefined) db.prepare("INSERT INTO order_procurement_cost VALUES (?,?,?)").run(id,cost,source);
    if (commission !== undefined) db.prepare("INSERT INTO agent_order_commissions VALUES (?,?,?)").run(id,commission,rule);
    if (state) db.prepare("INSERT INTO commission_controls VALUES (?,?)").run(id,state);
  }
  const d1 = {prepare: sql => ({bind:(...args) => db.prepare(sql).all(...args).map(row=>({...row}))})};
  const series = days => profitDays(profitQuery(d1,start,days),start,days);
  const review = date => db.prepare("SELECT id FROM business_orders WHERE 1=1"+reviewFilter+" ORDER BY id")
    .all(...reviewRange("review:"+date)).map(row=>row.id);
  return {add,series,review};
}

test("Beijing days are half-open. Only paid, confirmed business orders count", t => {
  assert.equal(businessDay(start-1),start-dayMs);
  assert.equal(businessDay(start+dayMs-1),start);
  assert.deepEqual(reviewRange("review:2026-12-28"),[start,start+dayMs]);
  for(const status of ["review:2026-02-29","review:2026-12-38","complete","review:2026-12-28T00:00"]) {
    assert.equal(reviewRange(status),null);
  }
  const {add,series,review} = fixture(t);
  add("yesterday",999,25,10,{offset:-1});
  add("opening",1990,0,undefined,{status:"processing"});
  add("closing",800,400,160,{offset:dayMs-1});
  add("tomorrow",3000,1000,100,{offset:dayMs});
  add("unpaid",10000,undefined,undefined,{status:"pending"});
  add("cancelled",5000,0,100,{status:"cancelled"});
  const [today,yesterday,empty]=series(3);
  assert.deepEqual(today,{day:"2026-12-28", orders:2, receipts:2790, refunds:0, cost:400,
    estimated:0, missing:0, uncertain:0, review:0, grossBase:2790, gross:2390, commission:160, profit:2230});
  assert.equal(yesterday.orders,1);
  assert.equal(yesterday.profit,964);
  assert.equal(empty.profit,0);
  assert.equal(empty.day,"2026-12-26");
  assert.deepEqual(review(today.day),[]);
});

test("Refunds reverse revenue and commission while spent inventory can produce a loss", t=>{
  const {add,series,review}=fixture(t);
  add("refunded",10000,6790,1300,{state:"refunded"});
  const [today]=series(7);
  assert.equal(today.receipts,10000);
  assert.equal(today.refunds,10000);
  assert.equal(today.cost,6790);
  assert.equal(today.grossBase,0);
  assert.equal(today.gross,-6790);
  assert.equal(today.profit,-6790);
  assert.equal(today.commission,0);
  assert.deepEqual(review(today.day),[]);
});

test("Unknown cost never counts as free inventory. Held or uncertain commission cannot inflate profit", t=>{
  const {add,series,review}=fixture(t);
  add("missing",3500,undefined,1000);
  add("negative",4000,-1,100);
  const [unknown]=series(1);
  for (const field of ["cost","grossBase","gross","commission","profit"]) assert.equal(unknown[field],null);
  add("provisional",4000,2500,500,{source:"provisional"});
  add("missingRule",2000,1500,50,{rule:0});
  add("hold",3000,500,200,{state:"held"});
  add("excess",2000,200,2001);
  add("verified",9000,5100,800);
  const [today]=series(30);
  assert.equal(today.orders,7);
  assert.equal(today.missing,2);
  assert.equal(today.estimated,1);
  assert.equal(today.uncertain,3);
  assert.equal(today.review,6);
  assert.equal(today.cost,9800);
  assert.equal(today.grossBase,20000);
  assert.equal(today.gross,10200);
  assert.equal(today.commission,1300);
  assert.equal(today.profit,4100);
  assert.deepEqual(review(today.day),["excess","hold","missing","missingRule","negative","provisional"]);
  assert.deepEqual(review("2026-12-27"),[]);
});
