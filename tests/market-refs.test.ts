import { test } from "node:test";
import assert from "node:assert/strict";
import { marketRefBlocks } from "../api/_lib/market-refs.ts";

test("only emits blocks for NO/CH/CA/SE", () => {
  assert.deepEqual(marketRefBlocks(["EU", "UK", "US"], "anything", "food_supplement"), []);
});

test("Norway: kosttilskuddforskriften + flags Ginkgo as a medicine", () => {
  const [b] = marketRefBlocks(["NO"], "Ginkgo biloba brain support, vitamin D 100 µg", "food_supplement");
  assert.match(b, /kosttilskuddforskriften/);
  assert.match(b, /80 µg\/day/);
  assert.match(b, /Ginkgo|ginkgo/);
  assert.match(b, /MEDICINE/);
});

test("Switzerland: PBV pricing + no 14-day withdrawal right", () => {
  const [b] = marketRefBlocks(["CH"], "Was CHF 89, now 49", "food_supplement");
  assert.match(b, /PBV Art\. 16/);
  assert.match(b, /14-day/);
});

test("Canada: NPN gap flagged when no NPN in supplement copy", () => {
  const [gap] = marketRefBlocks(["CA"], "Immune gummies, doctor recommended", "food_supplement");
  assert.match(gap, /NPN/);
  assert.match(gap, /page-level gap/);
  // ...and NOT flagged when an NPN number is present
  const [ok] = marketRefBlocks(["CA"], "Immune gummies NPN 80012345", "food_supplement");
  assert.doesNotMatch(ok, /page-level gap/);
});

test("Sweden: Marketing Control Act + child-advertising", () => {
  const [b] = marketRefBlocks(["SE"], "fun gummies kids love", "food_supplement");
  assert.match(b, /Marketing Control Act/);
  assert.match(b, /children/);
});
