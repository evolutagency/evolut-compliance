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
import { buildSystemPrompt, rulesCorpus } from "./rules.js";
import { registerContextBlock } from "./registers.js";
import { usContextBlock } from "./us-claims.js";
import { marketRefBlocks } from "./market-refs.js";
import { mergeVerification, type ModelVerdict } from "./verify.js";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
const TEMPERATURE = 0.2;
// Findings carry per-market notes + fixes and now richer source-grounding, so
// multi-market checks need generous headroom to avoid truncated (unparseable) JSON.
const MAX_TOKENS_AD = 3000;
const MAX_TOKENS_WEBSITE = 5000;
const MAX_TOKENS_RETRY_CAP = 8000;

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

  // Ground findings in the real sources: EU/GB authorised-claims register, and
  // the US DSHEA rule / FDA authorized-claims list / Prop 65 list.
  const copyText = `${a.phrase ?? ""} ${a.pageText ?? ""}`;
  const register = registerContextBlock(a.markets, copyText);
  if (register) parts.push(register);
  const us = usContextBlock(a.markets, copyText, a.category);
  if (us) parts.push(us);
  for (const block of marketRefBlocks(a.markets, copyText, a.category)) parts.push(block);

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

// Independent self-check pass: a second model call, given the rulebook and the
// findings, judges whether each finding is clearly grounded. Returns null on any
// failure so verification never blocks the main answer.
async function verifyWithModel(
  rulesText: string,
  findings: CheckResult["findings"],
): Promise<ModelVerdict[] | null> {
  if (findings.length === 0) return [];
  try {
    const system =
      "You are an independent compliance verifier. Below is the RULEBOOK.\n\n" +
      rulesText +
      "\n\nYou will receive FINDINGS produced by another reviewer. For EACH finding decide whether it is " +
      "clearly and correctly grounded in the rulebook: the legal_basis must be a real citation that appears " +
      "in the rulebook and is correctly applied, the verdict must follow from the rulebook, and it must not be " +
      "a shaky judgment call. Be skeptical — when uncertain, mark verified=false. Respond with ONLY JSON: " +
      '{"verdicts":[{"index":0,"verified":true,"note":""}]} — set note (<=18 words) only when verified is false. No prose, no fences.';
    const user =
      "FINDINGS:\n" +
      JSON.stringify(
        findings.map((f, i) => ({
          index: i,
          quote: f.quote,
          verdict: f.verdict,
          legal_basis: f.legal_basis,
          explanation: f.explanation,
        })),
      );
    const text = await callModel(system, user, 900);
    const cleaned = text.replace(/```json|```/g, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    const slice = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
    const parsed = JSON.parse(slice);
    if (!parsed || !Array.isArray(parsed.verdicts)) return null;
    return parsed.verdicts
      .map((v: Record<string, unknown>) => ({
        index: Number(v.index),
        verified: v.verified !== false,
        note: String(v.note ?? ""),
      }))
      .filter((v: ModelVerdict) => Number.isInteger(v.index));
  } catch {
    return null;
  }
}

// Attach verified/verify_note to each finding (deterministic citation-grounding +
// the model self-check).
async function verify(result: CheckResult, markets: MarketKey[]): Promise<CheckResult> {
  const corpus = rulesCorpus(markets);
  const modelVerdicts = await verifyWithModel(corpus, result.findings);
  result.findings = mergeVerification(result.findings, corpus.toLowerCase(), modelVerdicts);
  return result;
}

// Calls Claude, parses, retries ONCE with a corrective instruction on bad JSON,
// then falls back to raw text. Every parsed result is run through the self-check.
export async function runCheck(a: BuildPromptArgs): Promise<RunCheckResult> {
  const system = buildSystemPrompt(a.markets);
  const userPrompt = buildUserPrompt(a);
  const maxTokens = a.mode === "website" ? MAX_TOKENS_WEBSITE : MAX_TOKENS_AD;

  const first = await callModel(system, userPrompt, maxTokens);
  let parsed = tolerantParse(first);

  if (!parsed) {
    // Bad JSON is usually either stray prose/fences or a truncated (too-long)
    // reply — so retry once with a corrective instruction AND more output room.
    const correctivePrompt =
      userPrompt +
      "\n\nYour previous reply was not valid JSON (it may have been cut off). Respond again with ONLY the " +
      "complete JSON object described in your instructions — no prose, no markdown fences. Keep each finding " +
      "concise so the whole object fits.";
    const retryTokens = Math.min(maxTokens * 2, MAX_TOKENS_RETRY_CAP);
    const second = await callModel(system, correctivePrompt, retryTokens);
    parsed = tolerantParse(second);
    if (!parsed) return { raw: (second || first).trim() };
  }

  return { result: await verify(parsed, a.markets) };
}

export { MODEL };
