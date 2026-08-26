// Server-side copy of the output contract + shared enums. Kept separate from
// src/lib/types.ts because the frontend module imports Vite-only globals.

export type Verdict = "PROHIBITED" | "HIGH_RISK" | "NEEDS_CONTEXT" | "OK";

export interface Finding {
  quote: string;
  verdict: Verdict;
  legal_basis: string;
  explanation: string;
  fix: string;
  market_notes: string;
  // Added by the server-side self-check pipeline (not returned by the model).
  // verified === false → the UI shows a "Not verified" tag; verify_note explains why.
  verified?: boolean;
  verify_note?: string;
}

export interface CheckResult {
  overall: string;
  findings: Finding[];
  missing_context: string;
}

export type Mode = "ad" | "website";
export type MarketKey = "EU" | "SE" | "NO" | "CH" | "UK" | "US" | "CA";
export type CategoryKey =
  | "food_supplement"
  | "food"
  | "cosmetic"
  | "device"
  | "other";

export const MARKET_KEYS: MarketKey[] = ["EU", "SE", "NO", "CH", "UK", "US", "CA"];

export const CATEGORY_LABELS: Record<CategoryKey, string> = {
  food_supplement: "Food supplement",
  food: "Food / beverage",
  cosmetic: "Cosmetic",
  device: "Medical device",
  other: "Other / unknown",
};

export const MARKET_LABELS: Record<MarketKey, string> = {
  EU: "EU baseline",
  SE: "Sweden",
  NO: "Norway",
  CH: "Switzerland",
  UK: "United Kingdom",
  US: "USA",
  CA: "Canada",
};

const VALID_VERDICTS = new Set<Verdict>([
  "PROHIBITED",
  "HIGH_RISK",
  "NEEDS_CONTEXT",
  "OK",
]);

// Severity order for sorting audit findings most-severe first.
const SEVERITY: Record<Verdict, number> = {
  PROHIBITED: 0,
  HIGH_RISK: 1,
  NEEDS_CONTEXT: 2,
  OK: 3,
};

// Ported from the prototype's tolerantParse, hardened server-side: strips fences,
// then falls back to the outermost {...} slice.
export function tolerantParse(text: string): CheckResult | null {
  const cleaned = text.replace(/```json|```/g, "").trim();
  const candidates: string[] = [cleaned];
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) candidates.push(cleaned.slice(start, end + 1));

  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c);
      const normalised = normalise(parsed);
      if (normalised) return normalised;
    } catch {
      // try next candidate
    }
  }

  // Last resort: the reply was likely truncated (cut off mid-JSON). Salvage the
  // complete finding objects that DID come through rather than dumping raw text.
  return salvage(cleaned);
}

// Recover a usable result from truncated JSON: extract "overall" and every
// COMPLETE finding object from the findings array, dropping any incomplete
// trailing one. Returns null only if nothing usable was recovered.
function salvage(cleaned: string): CheckResult | null {
  const findingsKey = cleaned.indexOf('"findings"');
  if (findingsKey === -1) return null;
  const arrStart = cleaned.indexOf("[", findingsKey);
  if (arrStart === -1) return null;

  const findings: unknown[] = [];
  let i = arrStart + 1;
  while (i < cleaned.length) {
    const objStart = cleaned.indexOf("{", i);
    if (objStart === -1) break;
    // Walk to the matching close brace, respecting strings/escapes.
    let depth = 0;
    let inStr = false;
    let esc = false;
    let objEnd = -1;
    for (let j = objStart; j < cleaned.length; j++) {
      const ch = cleaned[j];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          objEnd = j;
          break;
        }
      }
    }
    if (objEnd === -1) break; // incomplete trailing object → stop
    try {
      findings.push(JSON.parse(cleaned.slice(objStart, objEnd + 1)));
    } catch {
      // skip an unparseable object
    }
    i = objEnd + 1;
    // Stop cleanly if the findings array closes before the next object.
    const closeBracket = cleaned.indexOf("]", i);
    const nextObj = cleaned.indexOf("{", i);
    if (closeBracket !== -1 && (nextObj === -1 || closeBracket < nextObj)) break;
  }

  if (findings.length === 0) return null;

  const overallMatch = cleaned.match(/"overall"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  let overall = "";
  if (overallMatch) {
    try {
      overall = JSON.parse(`"${overallMatch[1]}"`);
    } catch {
      overall = overallMatch[1];
    }
  }
  return normalise({ overall, findings, missing_context: "" });
}

// Accept only well-formed results; coerce/validate each finding so downstream
// (UI, logging) never sees an unexpected verdict or missing field.
function normalise(parsed: unknown): CheckResult | null {
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.findings)) return null;

  const findings: Finding[] = obj.findings
    .map((raw): Finding | null => {
      if (!raw || typeof raw !== "object") return null;
      const f = raw as Record<string, unknown>;
      const verdict = String(f.verdict ?? "").toUpperCase() as Verdict;
      if (!VALID_VERDICTS.has(verdict)) return null;
      return {
        quote: String(f.quote ?? ""),
        verdict,
        legal_basis: String(f.legal_basis ?? ""),
        explanation: String(f.explanation ?? ""),
        fix: String(f.fix ?? ""),
        market_notes: String(f.market_notes ?? ""),
      };
    })
    .filter((f): f is Finding => f !== null)
    .sort((a, b) => SEVERITY[a.verdict] - SEVERITY[b.verdict]);

  return {
    overall: String(obj.overall ?? ""),
    findings,
    missing_context: String(obj.missing_context ?? ""),
  };
}

export function topVerdict(result: CheckResult): Verdict | null {
  if (result.findings.length === 0) return null;
  // findings are already severity-sorted, so the first is the most severe.
  return result.findings[0].verdict;
}
