import { test } from "node:test";
import assert from "node:assert/strict";
import { usContextBlock, DSHEA_DISCLAIMER } from "../api/_lib/us-claims.ts";

test("only applies when US is a selected market", () => {
  assert.equal(usContextBlock(["EU"], "immune gummies", "food_supplement"), null);
  assert.equal(usContextBlock(["UK", "CA"], "heart health", "food_supplement"), null);
});

test("supplement copy gets the DSHEA disclaimer + disease-claim rule", () => {
  const b = usContextBlock(["US"], "daily immune support gummies", "food_supplement");
  assert.ok(b && b.includes(DSHEA_DISCLAIMER));
  assert.match(b!, /disease claim/i);
});

test("matches an FDA authorized health claim by topic", () => {
  const b = usContextBlock(["US"], "supports heart health with plant sterols", "food_supplement");
  assert.match(b!, /FDA AUTHORIZED HEALTH CLAIMS/);
  assert.match(b!, /Plant sterols/);
});

test("flags a Prop 65 chemical mentioned in the copy", () => {
  const b = usContextBlock(["US"], "trace lead and cadmium tested", "food_supplement");
  assert.match(b!, /PROP 65/);
  assert.match(b!, /lead/);
});
