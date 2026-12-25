import assert from "node:assert/strict";
import test from "node:test";
import { byDisplayOrder, byTierOrder, hasTierProducts, tierLabel, tierOrderRank } from "../src/lib/catalog-order.ts";

test("tierOrderRank and tierLabel recognize Plus, Pro, and Ultra multipliers", () => {
  assert.deepEqual(tierOrderRank("Gemini Plus · 独享月卡"), [1, 0]);
  assert.equal(tierLabel("Gemini Plus · 独享月卡"), "Plus");

  assert.deepEqual(tierOrderRank("Gemini Pro · 独享月卡"), [2, 0]);
  assert.equal(tierLabel("Gemini Pro · 独享月卡"), "Pro");

  assert.deepEqual(tierOrderRank("Gemini Ultra · 独享月卡"), [3, 0]);
  assert.equal(tierLabel("Gemini Ultra · 独享月卡"), "Ultra");

  assert.deepEqual(tierOrderRank("Gemini Ultra 5X · 独享月卡"), [3, 5]);
  assert.equal(tierLabel("Gemini Ultra 5X · 独享月卡"), "Ultra 5X");

  assert.deepEqual(tierOrderRank("Gemini Ultra10x · 独享月卡"), [3, 10]);
  assert.equal(tierLabel("Gemini Ultra10x · 独享月卡"), "Ultra 10X");

  assert.deepEqual(tierOrderRank("Gemini Ultra 20X · 独享月卡"), [3, 20]);
  assert.equal(tierLabel("Gemini Ultra 20X · 独享月卡"), "Ultra 20X");

  // Do not match substrings inside unrelated English words.
  assert.equal(tierOrderRank("Proxy 节点服务"), null);
  assert.equal(tierOrderRank("Muse AI · 超稳老号"), null);
  assert.equal(tierLabel("Muse AI · 超稳老号"), null);
});

test("byTierOrder orders Plus -> Pro -> Ultra (5x -> 10x -> 20x) while keeping tie order", () => {
  const input = [
    { key: "u20", title: "Gemini Ultra 20X · 独享月卡" },
    { key: "u5", title: "Gemini Ultra 5X · 独享月卡" },
    { key: "pro1m", title: "Gemini Pro · 独享月卡" },
    { key: "u10", title: "Gemini Ultra 10X · 独享月卡" },
    { key: "pro3m", title: "Gemini Pro · 3 个月兑换码" },
    { key: "plus", title: "Gemini Plus · 独享月卡" },
    { key: "other", title: "Gemini 周边配件" },
  ];
  assert.equal(hasTierProducts(input, item => item.title), true);
  assert.deepEqual(
    byTierOrder(input, item => item.title).map(item => item.key),
    ["plus", "pro1m", "pro3m", "u5", "u10", "u20", "other"],
  );
});

test("byDisplayOrder overrides default tier order when admin saves custom ranking", () => {
  const defaults = byTierOrder(
    [
      { key: "ultra5", title: "Gemini Ultra 5X · 独享月卡" },
      { key: "pro1m", title: "Gemini Pro · 独享月卡" },
      { key: "pro3m", title: "Gemini Pro · 3 个月兑换码" },
    ],
    item => item.title,
  );
  assert.deepEqual(defaults.map(item => item.key), ["pro1m", "pro3m", "ultra5"]);

  const customSaved = ["ultra5", "pro3m", "pro1m"];
  assert.deepEqual(
    byDisplayOrder(defaults, customSaved, item => item.key).map(item => item.key),
    customSaved,
  );
});
