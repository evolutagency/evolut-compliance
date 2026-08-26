import { test } from "node:test";
import assert from "node:assert/strict";
import { tolerantParse, topVerdict } from "../api/_lib/contract.ts";

// Acceptance test 8 (parse layer): the bad-JSON path. tolerantParse must recover
// fenced / prose-wrapped JSON and reject genuinely malformed output so the caller
// falls through to the retry + raw fallback.

test("parses clean JSON", () => {
  const r = tolerantParse(
    JSON.stringify({
      overall: "ok",
      findings: [
        {
          quote: "x",
          verdict: "OK",
          legal_basis: "n/a",
          explanation: "fine",
          fix: "none",
          market_notes: "",
        },
      ],
      missing_context: "",
    }),
  );
  assert.ok(r);
  assert.equal(r!.findings.length, 1);
  assert.equal(r!.overall, "ok");
});

test("recovers JSON wrapped in markdown fences and preamble", () => {
  const text =
    "Here is the result:\n```json\n" +
    JSON.stringify({
      overall: "wrapped",
      findings: [
        {
          quote: "q",
          verdict: "high_risk",
          legal_basis: "b",
          explanation: "e",
          fix: "f",
          market_notes: "",
        },
      ],
      missing_context: "",
    }) +
    "\n```\nHope that helps.";
  const r = tolerantParse(text);
  assert.ok(r, "should recover the JSON object");
  // verdict is upper-cased/normalised
  assert.equal(r!.findings[0].verdict, "HIGH_RISK");
});

test("salvages complete findings from a TRUNCATED reply (no raw dump)", () => {
  // Mimics a response cut off mid-way through the second finding.
  const truncated =
    '{"overall":"Several risky cosmetic claims.","findings":[' +
    '{"quote":"stellt die Hautschutzbarriere wieder her","verdict":"HIGH_RISK","legal_basis":"Directive 2001/83/EC","explanation":"implies a therapeutic effect","fix":"soften wording","market_notes":""},' +
    '{"quote":"hemmt einen Neurotransmitter","verdict":"PROHIBITED",';
  const r = tolerantParse(truncated);
  assert.ok(r, "should recover the one complete finding");
  assert.equal(r!.findings.length, 1);
  assert.equal(r!.findings[0].verdict, "HIGH_RISK");
  assert.match(r!.overall, /cosmetic/i);
});

test("returns null on genuinely malformed output (triggers retry/raw fallback)", () => {
  assert.equal(tolerantParse("I'm sorry, I cannot help with that."), null);
  assert.equal(tolerantParse("{ findings: [ oops not json"), null);
  assert.equal(tolerantParse(""), null);
});

test("drops findings with invalid verdicts and sorts by severity", () => {
  const r = tolerantParse(
    JSON.stringify({
      overall: "s",
      findings: [
        { quote: "a", verdict: "OK", legal_basis: "", explanation: "", fix: "", market_notes: "" },
        { quote: "b", verdict: "MAYBE", legal_basis: "", explanation: "", fix: "", market_notes: "" },
        { quote: "c", verdict: "PROHIBITED", legal_basis: "", explanation: "", fix: "", market_notes: "" },
        { quote: "d", verdict: "NEEDS_CONTEXT", legal_basis: "", explanation: "", fix: "", market_notes: "" },
      ],
      missing_context: "",
    }),
  );
  assert.ok(r);
  assert.equal(r!.findings.length, 3, "invalid verdict dropped");
  assert.deepEqual(
    r!.findings.map((f) => f.verdict),
    ["PROHIBITED", "NEEDS_CONTEXT", "OK"],
  );
  assert.equal(topVerdict(r!), "PROHIBITED");
});
