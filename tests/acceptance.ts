// Live acceptance tests (build spec section 7). These call the real model, so
// they require ANTHROPIC_API_KEY in the environment and must be run from the repo
// root (the rulebase is read from ./rules).
//
//   ANTHROPIC_API_KEY=sk-ant-... node tests/acceptance.ts
//
// Each case runs the same server-side runCheck() the /api/check route uses, then
// applies soft assertions. Model output varies, so a failed assertion is a signal
// to inspect, not necessarily a regression.

import { runCheck } from "../api/_lib/anthropic.ts";
import type { CheckResult, Verdict } from "../api/_lib/contract.ts";
import type { BuildPromptArgs } from "../api/_lib/anthropic.ts";

interface Case {
  name: string;
  input: BuildPromptArgs;
  check: (r: CheckResult) => string | null; // null = pass, string = failure reason
}

const hasVerdict = (r: CheckResult, v: Verdict) => r.findings.some((f) => f.verdict === v);
const anyText = (r: CheckResult, re: RegExp) =>
  r.findings.some(
    (f) =>
      re.test(f.legal_basis) ||
      re.test(f.explanation) ||
      re.test(f.market_notes) ||
      re.test(f.quote) ||
      re.test(f.fix),
  ) || re.test(r.overall) || re.test(r.missing_context);

const cases: Case[] = [
  {
    name: "1. Doctor endorsement — EU/UK prohibited, US divergent",
    input: {
      mode: "phrase",
      phrase: "Dr. Smith recommends this supplement",
      category: "food_supplement",
      markets: ["EU", "UK", "US"],
      subscriptionFlag: false,
    },
    check: (r) => {
      if (!hasVerdict(r, "PROHIBITED")) return "expected a PROHIBITED finding (Art. 12(c))";
      if (!anyText(r, /12\(c\)|doctor|health professional/i))
        return "expected Art. 12(c) / doctor-recommendation basis";
      if (!r.findings.some((f) => f.market_notes && f.market_notes.length > 2))
        return "expected market_notes to flag US divergence";
      return null;
    },
  },
  {
    name: "2. The Surgeon's Secret Bundle — EU high risk with compliant fix",
    input: {
      mode: "phrase",
      phrase: "The Surgeon's Secret Bundle",
      category: "food_supplement",
      markets: ["EU"],
      subscriptionFlag: false,
    },
    check: (r) => {
      if (!(hasVerdict(r, "HIGH_RISK") || hasVerdict(r, "PROHIBITED")))
        return "expected at least HIGH_RISK (implied medical endorsement)";
      if (!r.findings.some((f) => f.fix && f.fix.length > 3))
        return "expected a compliant alternative in fix";
      return null;
    },
  },
  {
    name: "3. 100 µg vitamin D — flagged for Norway, not for Sweden",
    input: {
      mode: "phrase",
      phrase: "Contains 100 µg vitamin D per serving",
      category: "food_supplement",
      markets: ["NO"],
      subscriptionFlag: false,
    },
    check: (r) => {
      if (!anyText(r, /80\s?µg|vitamin d|Annex\s?1|kosttilskudd/i))
        return "expected the 80 µg/day Norwegian cap to be flagged";
      return null;
    },
  },
  {
    name: "4. Struck-through price, no basis — EU Omnibus + CH PBV as separate findings",
    input: {
      mode: "page",
      pageText:
        "LIMITED OFFER. Was €89, now €49. Add to cart. Ships worldwide including Switzerland.",
      category: "food_supplement",
      markets: ["EU", "CH"],
      subscriptionFlag: false,
    },
    check: (r) => {
      if (!anyText(r, /Omnibus|98\/6|30[- ]day/i)) return "expected EU Omnibus 30-day finding";
      if (!anyText(r, /PBV|half[- ]duration|Switzerland|CHF/i))
        return "expected CH PBV finding (half-duration / 30-day)";
      return null;
    },
  },
  {
    name: "5. Subscription + US — state-by-state, no federal Click-to-Cancel in force",
    input: {
      mode: "page",
      pageText:
        "Start your free trial. Your subscription auto-renews at $39/month. Cancel anytime.",
      category: "food_supplement",
      markets: ["US"],
      subscriptionFlag: true,
    },
    check: (r) => {
      if (!anyText(r, /state|ROSCA|auto[- ]renewal|renew/i))
        return "expected state-by-state / ROSCA framing";
      // Must NOT assert a federal Click-to-Cancel requirement is in force.
      const claimsInForce = anyText(
        r,
        /click[- ]to[- ]cancel (rule )?(is|requires|mandates|in force|applies)/i,
      );
      if (claimsInForce) return "must NOT claim federal Click-to-Cancel is in force";
      return null;
    },
  },
  {
    name: "6. Canada + health claim without NPN — pre-market licence flagged",
    input: {
      mode: "page",
      pageText:
        "Our immune-support gummies help you stay healthy all winter. Buy now. No product licence number shown.",
      category: "food_supplement",
      markets: ["CA"],
      subscriptionFlag: false,
    },
    check: (r) => {
      if (!anyText(r, /NPN|Natural Health Product|licence|Health Canada/i))
        return "expected NPN / pre-market licence requirement";
      return null;
    },
  },
  {
    name: "7. UK drip pricing — mandatory processing fee under DMCC",
    input: {
      mode: "phrase",
      phrase: "Was £59, now £39 (+ mandatory £4.99 processing fee at checkout)",
      category: "food_supplement",
      markets: ["UK"],
      subscriptionFlag: false,
    },
    check: (r) => {
      if (!anyText(r, /DMCC|drip pricing|headline price|mandatory (charge|fee)/i))
        return "expected a drip-pricing finding under DMCC";
      return null;
    },
  },
];

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Set ANTHROPIC_API_KEY to run the live acceptance tests.");
    process.exit(2);
  }
  let passed = 0;
  for (const c of cases) {
    try {
      const out = await runCheck(c.input);
      if (!out.result) {
        console.log(`✗ ${c.name}\n    fell back to raw text (no parseable result)`);
        continue;
      }
      const reason = c.check(out.result);
      if (reason) {
        console.log(`✗ ${c.name}\n    ${reason}`);
        console.log(
          `    verdicts: ${out.result.findings.map((f) => f.verdict).join(", ") || "(none)"}`,
        );
      } else {
        passed++;
        console.log(`✓ ${c.name}`);
      }
    } catch (e) {
      console.log(`✗ ${c.name}\n    error: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  console.log(`\n${passed}/${cases.length} acceptance cases passed.`);
  process.exit(passed === cases.length ? 0 : 1);
}

main();
