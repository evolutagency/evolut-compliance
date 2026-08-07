import { test } from "node:test";
import assert from "node:assert/strict";
import { matchRegisterEntries, registerContextBlock } from "../api/_lib/registers.ts";

test("matches authorised nutrient entries in copy", () => {
  const m = matchRegisterEntries("Contains 100 µg vitamin D and 80 mg vitamin C per serving");
  const nutrients = m.map((e) => e.nutrient);
  assert.ok(nutrients.includes("Vitamin D"));
  assert.ok(nutrients.includes("Vitamin C"));
});

test("flags non-authorised ingredients (collagen, hyaluronic acid)", () => {
  const m = matchRegisterEntries("Marine collagen + hyaluronic acid glow gummies");
  const nonAuth = m.filter((e) => e.status === "non_authorised").map((e) => e.nutrient);
  assert.ok(nonAuth.some((n) => n.startsWith("Collagen")));
  assert.ok(nonAuth.some((n) => n.startsWith("Hyaluronic")));
});

test("register block skips markets without a claims register (US, CA)", () => {
  assert.equal(registerContextBlock(["US"], "vitamin c immune"), null);
  assert.equal(registerContextBlock(["CA"], "vitamin d bones"), null);
  const eu = registerContextBlock(["EU"], "vitamin c for immune support");
  assert.ok(eu && /AUTHORISED/.test(eu) && /Vitamin C/.test(eu) && /EU REGISTER/.test(eu));
});

test("UK selected → block cites the GB Register", () => {
  const uk = registerContextBlock(["UK"], "vitamin c for immune support");
  assert.ok(uk && /GB REGISTER/.test(uk) && /"GB Register"/.test(uk) && /AUTHORISED/.test(uk));
});

test("EU + UK selected → cites both and notes they mirror", () => {
  const both = registerContextBlock(["EU", "UK"], "marine collagen glow");
  assert.ok(both && both.includes('"EU Register"') && both.includes('"GB Register"'));
  assert.match(both!, /mirror/i);
  assert.match(both!, /NOT ON THE REGISTER/); // collagen
});

test("Sweden and Norway apply the EU Register; Switzerland its own list", () => {
  assert.match(registerContextBlock(["SE"], "vitamin c immune")!, /EU REGISTER/);
  assert.match(registerContextBlock(["NO"], "vitamin d bones")!, /EU REGISTER/);
  const ch = registerContextBlock(["CH"], "vitamin c immune");
  assert.ok(ch && /SWISS PERMITTED-CLAIMS LIST/.test(ch) && ch.includes('"Swiss permitted-claims list"'));
});

test("register context block is null when no nutrients mentioned", () => {
  assert.equal(registerContextBlock(["EU"], "buy now, limited stock, free shipping"), null);
});
