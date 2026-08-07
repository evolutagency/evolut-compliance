import Anthropic from "@anthropic-ai/sdk";
import {
  tolerantParse,
  type CategoryKey,
  type CheckResult,
  type MarketKey,
  type Mode,
  CATEGORY_LABELS,
  MARKET_LABELS,
} from "./contract.js";
import { buildSystemPrompt } from "./rules.js";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
const TEMPERATURE = 0.2;
const MAX_TOKENS_AD = 1500;
const MAX_TOKENS_WEBSITE = 4000;

// Extra guidance applied only in Ad copy check mode.
const AD_INSTRUCTION =
  "You are judging short-form paid ad copy (a single ad or ad fragment). Keep every 'fix' punchy and on-brand so it preserves the marketing hook — do not turn it into legal boilerplate. " +
  "When a flagged claim would ALSO very likely be rejected by Meta or TikTok ad review — e.g. personal attributes, before/after imagery, or medical imagery/endorsement — append a short 'Platform note: ...' sentence to the END of that finding's explanation.";

// The subscription rule modules to switch on when the page carries an
// auto-renewal offer (section 4/5 of the build spec).
const SUBSCRIPTION_INSTRUCTION =
  "This copy includes a subscription / auto-renewal offer. Apply the subscription rule modules: " +
  "EU Directive 2011/83/EU (pre-contract disclosure, 14-day withdrawal, obligation-to-pay button, negative-option consent); " +
  "UK DMCC 2024 subscription-contract rules; " +
  "US ROSCA + state auto-renewal laws, using the state-by-state review framing (do NOT claim a federal Click-to-Cancel requirement is currently in force — it was vacated in July 2025); " +
  "CH surcharge/optional-cost explicit opt-in.";

export interface BuildPromptArgs {
  mode: Mode;
  phrase?: string;
  pageText?: string;
  url?: string;
  category: CategoryKey;
  markets: MarketKey[];
  subscriptionFlag: boolean;
}

// Mirrors the prototype's runCheck() prompt assembly, server-side.
export function buildUserPrompt(a: BuildPromptArgs): string {
  const parts: string[] = [];
  parts.push(
    `Mode: ${a.mode === "ad" ? "single paid-ad copy check" : "full-page website audit"}`,
  );
  parts.push(`Product category (user-selected): ${CATEGORY_LABELS[a.category]}`);
  parts.push(
    `Target market(s): ${a.markets.map((k) => MARKET_LABELS[k]).join(", ")}. ` +
      `Apply the corresponding market overlay(s). ` +
      (a.markets.length > 1
        ? "Where verdicts or reasoning differ between the selected markets, state the difference in market_notes."
        : ""),
  );
  if (a.mode === "ad") parts.push(AD_INSTRUCTION);
  if (a.mode === "website" && a.subscriptionFlag) parts.push(SUBSCRIPTION_INSTRUCTION);
  if (a.phrase && a.phrase.trim())
    parts.push(`Copy fragment to evaluate:\n"""${a.phrase.trim()}"""`);
  if (a.pageText && a.pageText.trim())
    parts.push(`Page content to audit:\n"""${a.pageText.trim()}"""`);
  if (a.url && a.url.trim() && !a.pageText)
    parts.push(`Product/landing page URL for context: ${a.url.trim()}`);
  parts.push("Return ONLY the JSON object described in your instructions.");
  return parts.join("\n\n");
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured.");
    client = new Anthropic({ apiKey });
  }
  return client;
}

async function callModel(
  system: string,
  userPrompt: string,
  maxTokens: number,
): Promise<string> {
  const res = await getClient().messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    temperature: TEMPERATURE,
    system,
    messages: [{ role: "user", content: userPrompt }],
  });
  return res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");
}

export interface RunCheckResult {
  result?: CheckResult;
  raw?: string;
}

// Calls Claude, parses, retries ONCE with a corrective instruction on bad JSON,
// then falls back to returning the raw text.
export async function runCheck(a: BuildPromptArgs): Promise<RunCheckResult> {
  const system = buildSystemPrompt(a.markets);
  const userPrompt = buildUserPrompt(a);
  const maxTokens = a.mode === "website" ? MAX_TOKENS_WEBSITE : MAX_TOKENS_AD;

  const first = await callModel(system, userPrompt, maxTokens);
  const parsed = tolerantParse(first);
  if (parsed) return { result: parsed };

  // Retry once with a corrective instruction before giving up.
  const correctivePrompt =
    userPrompt +
    "\n\nYour previous reply was not valid JSON. Respond again with ONLY the JSON object " +
    "described in your instructions — no prose, no markdown fences.";
  const second = await callModel(system, correctivePrompt, maxTokens);
  const parsed2 = tolerantParse(second);
  if (parsed2) return { result: parsed2 };

  // Final fallback: hand back the raw text so the UI can render it.
  return { raw: (second || first).trim() };
}

export { MODEL };
