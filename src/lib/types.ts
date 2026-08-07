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
  // Set by the server's self-check pipeline. verified === false → show a
  // "Not verified" tag; verify_note explains why (e.g. citation not in rulebook).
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

export interface CheckRequest {
  mode: Mode;
  phrase?: string;
  pageText?: string;
  url?: string;
  category: CategoryKey;
  markets: MarketKey[];
  subscriptionFlag: boolean;
}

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

// Per-market regulatory reference shown in the chip "i" popovers, as bullet lists.
export const MARKET_INFO: Record<MarketKey, { regulator: string[]; laws: string[] }> = {
  EU: {
    regulator: [
      "European Commission — authorises health claims and maintains the EU Register",
      "EFSA (European Food Safety Authority) — scientific evaluation of health claims",
      "National food-safety & consumer-protection authorities — enforcement in each member state",
    ],
    laws: [
      "Reg. (EC) 1924/2006 — nutrition & health claims",
      "UCPD 2005/29/EC + Annex I blacklist — misleading practices",
      "Price Indication Dir. 98/6/EC + Omnibus (EU) 2019/2161 — reference pricing",
      "Consumer Rights Dir. 2011/83/EU — subscriptions & 14-day withdrawal",
      "Novel Foods Reg. (EU) 2015/2283",
      "Food Supplements Dir. 2002/46/EC",
      "Medicinal borderline Dir. 2001/83/EC",
    ],
  },
  SE: {
    regulator: [
      "Konsumentverket / Konsumentombudsmannen (KO) — consumer & marketing",
      "Livsmedelsverket — food",
      "Läkemedelsverket — medicines",
    ],
    laws: [
      "Full EU baseline applies",
      "Marketing Control Act (marknadsföringslagen)",
      "No national supplement notification or vitamin/mineral caps",
      "Among the strictest EU regimes on child-directed advertising",
      "Swedish-language labelling required",
    ],
  },
  NO: {
    regulator: [
      "Mattilsynet (Norwegian Food Safety Authority)",
      "Legemiddelverket — medicines",
      "EEA member — most EU rules apply",
    ],
    laws: [
      "Kosttilskuddforskriften — e.g. vitamin D max 80 µg/day; Annex 1/2 limits & positive list",
      "'Other substances' notification (forskrift 2010-02-26-247)",
      "Marketing Control Act",
      "Some botanicals (Ginkgo, valerian) are classed as medicines",
      "Norwegian labelling required",
    ],
  },
  CH: {
    regulator: [
      "FSVO / FDHA — food & permitted claims",
      "SECO — pricing & unfair competition",
      "Not EU/EEA — a separate legal system",
    ],
    laws: [
      "Swiss permitted-claims list (FDHA food information ordinance)",
      "Its own novel-food authorisation",
      "Unfair Competition Act (UWG)",
      "Price Disclosure Ordinance (PBV Art. 16, amended 1 Jan 2025)",
      "No general 14-day online withdrawal right; prices in CHF",
    ],
  },
  UK: {
    regulator: [
      "FSA (Food Standards Agency)",
      "CMA (Competition & Markets Authority)",
      "ASA (Advertising Standards Authority)",
      "GB, post-Brexit",
    ],
    laws: [
      "Assimilated Reg. 1924/2006 + the GB Nutrition & Health Claims Register",
      "Separate GB novel-food authorisation",
      "DMCC Act 2024 — fake reviews & drip pricing (in force 6 Apr 2025)",
      "CAP Code",
      "Consumer Contracts Regulations 2013 — 14-day cancellation",
    ],
  },
  US: {
    regulator: [
      "FDA (Food & Drug Administration)",
      "FTC (Federal Trade Commission)",
      "State Attorneys General",
    ],
    laws: [
      "DSHEA — structure/function claims + mandatory FDA disclaimer; disease claims barred",
      "FTC Act §5 & Health Products Compliance Guidance",
      "Endorsement Guides; Consumer Reviews & Testimonials Rule",
      "Subscriptions: ROSCA + ~30 state auto-renewal laws (federal 'Click-to-Cancel' vacated July 2025)",
      "Pricing: FTC Guides + state law; California Prop 65",
    ],
  },
  CA: {
    regulator: [
      "Health Canada — Natural Health Products / NPN licensing",
      "Competition Bureau",
      "OQLF — Quebec language",
    ],
    laws: [
      "Food and Drugs Act — NHP pre-market licence (NPN) required; only licensed claims allowed",
      "Competition Act — ordinary-selling-price volume/time tests, drip pricing, pre-claim testing",
      "Quebec French-language rules (Charter of the French Language / Bill 96)",
      "CASL — email/SMS consent",
    ],
  },
};
