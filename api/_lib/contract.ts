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
  return null;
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
