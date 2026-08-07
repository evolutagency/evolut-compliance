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

test("register context block only applies to EU/UK", () => {
  assert.equal(registerContextBlock(["US"], "vitamin c immune"), null);
  assert.equal(registerContextBlock(["CA", "NO"], "vitamin d bones"), null);
  const eu = registerContextBlock(["EU"], "vitamin c for immune support");
  assert.ok(eu && /AUTHORISED/.test(eu) && /Vitamin C/.test(eu));
});

test("register context block is null when no nutrients mentioned", () => {
  assert.equal(registerContextBlock(["EU"], "buy now, limited stock, free shipping"), null);
});
