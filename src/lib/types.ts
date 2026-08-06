// The output contract — final, mirrored between client and server. Do not change
// the verdict levels or the Finding/CheckResult shape without updating the rulebook.

export type Verdict = "PROHIBITED" | "HIGH_RISK" | "NEEDS_CONTEXT" | "OK";

export interface Finding {
  quote: string;
  verdict: Verdict;
  legal_basis: string;
  explanation: string;
  fix: string;
  market_notes: string;
}

export interface CheckResult {
  overall: string;
  findings: Finding[];
  missing_context: string;
}

export type Mode = "phrase" | "page";

export type MarketKey = "EU" | "SE" | "NO" | "CH" | "UK" | "US" | "CA";

export type CategoryKey =
  | "food_supplement"
  | "food"
  | "cosmetic"
  | "device"
  | "other";

export interface CheckRequest {
  mode: Mode;
  phrase?: string;
  pageText?: string;
  url?: string;
  category: CategoryKey;
  markets: MarketKey[];
  subscriptionFlag: boolean;
}

// The API always returns the parsed result on success; on the bad-JSON fallback
// path it returns `raw` (the model's unparseable text) instead.
export interface CheckResponse {
  result?: CheckResult;
  raw?: string;
  rulebase_version: string;
}

export const VERDICTS: Record<
  Verdict,
  { label: string; color: string; bg: string }
> = {
  PROHIBITED: { label: "Prohibited", color: "#B3261E", bg: "#FBEDEB" },
  HIGH_RISK: { label: "High risk", color: "#B45309", bg: "#FCF3E4" },
  NEEDS_CONTEXT: { label: "Needs context", color: "#4A5568", bg: "#EFF0F2" },
  OK: { label: "No issue found", color: "#1E6B45", bg: "#E9F4EE" },
};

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

export const MARKET_ORDER: MarketKey[] = ["EU", "SE", "NO", "CH", "UK", "US", "CA"];
