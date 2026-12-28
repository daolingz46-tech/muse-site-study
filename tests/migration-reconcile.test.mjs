import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

test("reconcile an already-applied inventory migration without modifying existing rows", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON; CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE,applied_at TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL);");
    const files = readdirSync("migrations").filter(name => name.endsWith(".sql")).sort();
    for (const file of files.filter(name => name < "0013")) {
      db.exec(readFileSync(`migrations/${file}`, "utf8"));
      if (file < "0012") db.prepare("INSERT INTO d1_migrations(name) VALUES(?)").run(file);
    }
    db.prepare("INSERT INTO inventory_cards(id,product,card,cardHash,tradeNo,createdAt) VALUES(?,?,?,?,?,?)").run("sample", "muse", "test-only", "test-hash", "test-order", 1);
    assert.throws(() => db.exec(readFileSync("migrations/0012_inventory_delivery_history.sql", "utf8")));
    const unique = db.prepare("SELECT count(*) AS n FROM pragma_index_list('inventory_cards') AS i WHERE i.[unique]=1 AND i.origin='u' AND (SELECT group_concat(name) FROM pragma_index_info(i.name)) IN ('cardHash','orderId')").get();
    assert.equal(unique.n, 2);
    for (const [table, field, target] of [["inventory_cards","orderId","orders"],["delivery_history","orderId","orders"],["supplier_fulfillment","inventoryId","inventory_cards"]]) {
      assert.ok(db.prepare(`SELECT 1 FROM pragma_foreign_key_list(?) WHERE [from]=? AND [table]=? AND [to]='id'`).get(table,field,target));
    }
    db.prepare("INSERT INTO d1_migrations(name) SELECT ? WHERE NOT EXISTS(SELECT 1 FROM d1_migrations WHERE name=?)").run("0012_inventory_delivery_history.sql","0012_inventory_delivery_history.sql");
    for (const file of files.filter(name => name >= "0013")) { db.exec(readFileSync(`migrations/${file}`, "utf8")); db.prepare("INSERT INTO d1_migrations(name) VALUES(?)").run(file); }
    assert.equal(db.prepare("SELECT card FROM inventory_cards WHERE id='sample'").get().card, "test-only");
    assert.equal(db.prepare("SELECT count(*) AS n FROM d1_migrations WHERE name='0012_inventory_delivery_history.sql'").get().n, 1);
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='commission_controls'").get());
  } finally { db.close(); }
});

test("partner pricing preserves all previous rates and supports orderless signups", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON");
    for(const file of readdirSync("migrations").filter(f=>f.endsWith(".sql") && f<"0079").sort())
      db.exec(readFileSync("migrations/"+file,"utf8"));
    const add = tier=>{
      db.prepare("INSERT INTO agents(id,name,referralCode,status,createdAt) VALUES(?,?,?,'active',1)").run(tier,tier,tier);
      db.prepare("INSERT INTO agent_partners VALUES(?,1)").run(tier);
    };
    for(const [tier,rate] of [["partner-basic",4000],["partner-pro",6000],["partner-max",8000]]){
      add(tier);
      db.prepare("INSERT INTO orders(id,requestHash,inputHash,tokenHash,code,activeCode,product,title,amountCents,target,method,createdAt,expiresAt,updatedAt) VALUES(?,?,'test','test',?,0,'partner',?,1,'test','alipay',1,2,1)").run(tier,tier,String(rate),tier);
      db.prepare("INSERT INTO paid_partners VALUES(?,?,?,?,1)").run(tier,tier,tier,rate);
    }
    const accounts=()=>db.prepare("SELECT * FROM paid_partners ORDER BY agentId").all();
    const previous=accounts();
    db.exec(readFileSync("migrations/0079_partner_rates.sql","utf8"));
    assert.deepEqual(accounts(),previous);
    for(const id of ["free1","free2"]){
      add(id);
      db.prepare("INSERT INTO paid_partners VALUES(?,NULL,'partner-basic',2000,1)").run(id);
    }
    assert.equal(accounts().length,5);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
    assert.deepEqual(db.prepare("SELECT * FROM eligible_partner_bonuses").all(),[]);
  } finally { db.close(); }
});
