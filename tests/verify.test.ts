import { test } from "node:test";
import assert from "node:assert/strict";
import { citationGrounded, mergeVerification } from "../api/_lib/verify.ts";
import type { Finding } from "../api/_lib/contract.ts";

const CORPUS = (
  "reg. (ec) 1924/2006 ... art. 12(c) ... directive 98/6/ec omnibus 2019/2161 ... " +
  "pbv art. 16 ... uwg ... dmcc act 2024 ... dshea ... rosca ... npn ... fda ... ftc act §5 ... " +
  "eu register of nutrition and health claims ... gb nutrition and health claims register ... " +
  "marketing control act ... california prop 65 ... competition act"
).toLowerCase();

test("citationGrounded: real citation in the corpus passes", () => {
  assert.equal(citationGrounded("Art. 12(c) Reg. 1924/2006", CORPUS), true);
  assert.equal(citationGrounded("Directive 98/6/EC (Omnibus)", CORPUS), true);
  assert.equal(citationGrounded("PBV Art. 16", CORPUS), true);
  assert.equal(citationGrounded("DSHEA structure/function", CORPUS), true);
  assert.equal(citationGrounded("California Prop 65", CORPUS), true);
});

test("citationGrounded: EU/GB Register citations pass", () => {
  assert.equal(citationGrounded("EU Register", CORPUS), true);
  assert.equal(citationGrounded("GB Register", CORPUS), true);
});

test("citationGrounded: US citations (FDA/DSHEA, FTC) pass", () => {
  assert.equal(citationGrounded("FDA / DSHEA", CORPUS), true);
  assert.equal(citationGrounded("FTC Act §5", CORPUS), true);
  assert.equal(citationGrounded("FDA authorized health claim", CORPUS), true);
});

test("citationGrounded: fabricated regulation number fails", () => {
  assert.equal(citationGrounded("Art. 3 Reg. 9999/9999", CORPUS), false);
  assert.equal(citationGrounded("", CORPUS), false);
});

function f(partial: Partial<Finding>): Finding {
  return {
    quote: "q",
    verdict: "HIGH_RISK",
    legal_basis: "",
    explanation: "e",
    fix: "x",
    market_notes: "",
    ...partial,
  };
}

test("mergeVerification: grounded + no model flag → verified", () => {
  const out = mergeVerification([f({ legal_basis: "Art. 12(c) Reg. 1924/2006" })], CORPUS, null);
  assert.equal(out[0].verified, true);
});

test("mergeVerification: ungrounded citation → Not verified with rulebook note", () => {
  const out = mergeVerification([f({ legal_basis: "Reg. 9999/9999" })], CORPUS, null);
  assert.equal(out[0].verified, false);
  assert.match(out[0].verify_note ?? "", /rulebook|citation/i);
});

test("mergeVerification: model flags a grounded finding → Not verified with model note", () => {
  const out = mergeVerification(
    [f({ legal_basis: "Art. 12(c) Reg. 1924/2006" })],
    CORPUS,
    [{ index: 0, verified: false, note: "verdict is a judgment call" }],
  );
  assert.equal(out[0].verified, false);
  assert.equal(out[0].verify_note, "verdict is a judgment call");
});
