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

// Per-market regulatory reference shown in the chip "i" popovers.
export const MARKET_INFO: Record<MarketKey, { regulator: string; laws: string }> = {
  EU: {
    regulator:
      "National consumer- and food-safety authorities enforcing harmonised EU law; advertising self-regulation via EASA.",
    laws: "Reg. (EC) 1924/2006 (nutrition & health claims), UCPD 2005/29/EC + Annex I blacklist, Price Indication Dir. 98/6/EC as amended by the Omnibus Dir. (EU) 2019/2161, Consumer Rights Dir. 2011/83/EU, Novel Foods Reg. (EU) 2015/2283, Food Supplements Dir. 2002/46/EC, medicinal borderline Dir. 2001/83/EC.",
  },
  SE: {
    regulator:
      "Konsumentverket / Konsumentombudsmannen (KO); Livsmedelsverket (food); Läkemedelsverket (medicines).",
    laws: "Full EU baseline + the Marketing Control Act (marknadsföringslagen). No national supplement notification or vitamin/mineral caps. Among the strictest EU regimes on child-directed advertising; Swedish-language labelling.",
  },
  NO: {
    regulator:
      "Mattilsynet (Norwegian Food Safety Authority); Legemiddelverket (medicines). EEA member — most EU rules apply.",
    laws: "Kosttilskuddforskriften (e.g. vitamin D max 80 µg/day; Annex 1/2 limits & positive list), 'other substances' notification (forskrift 2010-02-26-247), Marketing Control Act. Some botanicals (Ginkgo, valerian) are classed as medicines. Norwegian labelling required.",
  },
  CH: {
    regulator:
      "FSVO / FDHA (food & permitted claims); SECO (pricing & unfair competition). Not EU/EEA — a separate legal system.",
    laws: "Swiss permitted-claims list (FDHA food information ordinance), its own novel-food authorisation, Unfair Competition Act (UWG), Price Disclosure Ordinance (PBV Art. 16, amended 1 Jan 2025). No general 14-day online withdrawal right; prices in CHF.",
  },
  UK: {
    regulator:
      "FSA (Food Standards Agency); CMA (Competition & Markets Authority); ASA (Advertising Standards Authority). GB, post-Brexit.",
    laws: "Assimilated Reg. 1924/2006 + the GB Nutrition & Health Claims Register, separate GB novel-food authorisation, DMCC Act 2024 (fake reviews & drip pricing, in force 6 Apr 2025), the CAP Code, Consumer Contracts Regulations 2013 (14-day cancellation).",
  },
  US: {
    regulator:
      "FDA (Food & Drug Administration); FTC (Federal Trade Commission); state Attorneys General.",
    laws: "DSHEA (structure/function claims + mandatory FDA disclaimer; disease claims barred), FTC Act §5 & Health Products Compliance Guidance, Endorsement Guides, Consumer Reviews & Testimonials Rule. Subscriptions: ROSCA + ~30 state auto-renewal laws (the federal 'Click-to-Cancel' rule was vacated July 2025). Pricing: FTC Guides + state law; California Prop 65.",
  },
  CA: {
    regulator:
      "Health Canada (Natural Health Products / NPN licensing); Competition Bureau; OQLF (Quebec language).",
    laws: "Food and Drugs Act — an NHP pre-market licence (NPN) is required and only licensed claims may be made. Competition Act (ordinary-selling-price volume/time tests, drip pricing, pre-claim testing). Quebec French-language rules (Charter of the French Language / Bill 96); CASL for email/SMS.",
  },
};
