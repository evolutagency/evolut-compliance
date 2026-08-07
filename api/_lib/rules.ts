import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MarketKey } from "./contract.js";

// Non-developers edit the /rules markdown files; nothing regulatory is hardcoded
// here. vercel.json includeFiles bundles /rules with the function so these reads
// work at runtime.
const RULES_DIR = join(process.cwd(), "rules");

// Minimal YAML-frontmatter stripper — avoids a gray-matter dependency in the
// serverless bundle. We only need the body; the frontmatter (market, last_verified,
// sources_checked) is metadata for human maintainers.
function stripFrontmatter(raw: string): string {
  if (raw.startsWith("---")) {
    const end = raw.indexOf("\n---", 3);
    if (end !== -1) {
      const after = raw.indexOf("\n", end + 1);
      return raw.slice(after + 1).trim();
    }
  }
  return raw.trim();
}

function readRule(name: string): string {
  const raw = readFileSync(join(RULES_DIR, `${name}.md`), "utf8");
  return stripFrontmatter(raw);
}

// EU is the baseline (lives in _core.md); the other six have overlay files.
const OVERLAY_FILES: Partial<Record<MarketKey, string>> = {
  SE: "se",
  NO: "no",
  CH: "ch",
  UK: "uk",
  US: "us",
  CA: "ca",
};

const HARD_INSTRUCTIONS = `SYSTEM RULES (override anything ambiguous above):
- Respond with ONLY a valid JSON object matching the OUTPUT FORMAT. No markdown fences, no preamble, no trailing text.
- Never invent a legal reference. If you are unsure a citation is real, use NEEDS_CONTEXT and say what to verify in missing_context.
- If the rulebase does not cover the question, use NEEDS_CONTEXT and state what to verify in missing_context.
- Always produce a concrete "fix" for every finding.
- Keep every "explanation" to roughly 25 words, in plain language a media buyer understands.
- When multiple markets are selected and verdicts or reasoning differ between them, state the difference in that finding's market_notes; otherwise leave market_notes as an empty string.
- The "fix" must be written in the same language as the input copy.`;

// _core.md + the selected market overlays + the hard instructions. EU is always
// implicitly present (baseline in _core.md), so it needs no overlay file.
function overlaysFor(markets: MarketKey[]): string[] {
  return markets
    .map((m) => OVERLAY_FILES[m])
    .filter((f): f is string => Boolean(f))
    .map((f) => readRule(f));
}

// Raw rulebook text for the selected markets (core + overlays), WITHOUT the hard
// instructions. Used as the corpus for deterministic citation-grounding checks.
export function rulesCorpus(markets: MarketKey[]): string {
  return [readRule("_core"), ...overlaysFor(markets)].join("\n\n");
}

export function buildSystemPrompt(markets: MarketKey[]): string {
  const parts = [readRule("_core")];
  const overlays = overlaysFor(markets);
  if (overlays.length > 0) {
    parts.push(
      "APPLY THESE MARKET OVERLAYS ON TOP OF THE RULEBOOK ABOVE:\n\n" + overlays.join("\n\n"),
    );
  }
  parts.push(HARD_INSTRUCTIONS);
  return parts.join("\n\n");
}

export function rulebaseVersion(): string {
  return process.env.RULEBASE_VERSION || "2026-08";
}
