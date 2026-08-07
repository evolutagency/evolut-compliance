import type { MarketKey } from "./contract.js"; // type-only import (stripped at runtime)

// A CURATED SEED SUBSET of the EU Register of nutrition & health claims (Reg.
// 1924/2006), which the GB register mirrors for pre-2021 authorisations. This is
// NOT the full register — it demonstrates the source-grounding path with real,
// well-established entries. Load the full official datasets via
// scripts/ingest-registers.md before relying on register lookups in production.

export interface AuthorisedClaim {
  nutrient: string;
  keywords: string[]; // lowercased triggers matched against the input copy
  status: "authorised" | "non_authorised";
  claim: string; // exact authorised wording, or a note for non-authorised ingredients
  conditions?: string;
  register: "EU" | "GB";
  source: string;
}

const SOURCE = "EU Register of nutrition and health claims (Reg. 1924/2006)";
const NRV =
  "Only for foods that are at least a source of the nutrient (≥15% of the NRV per 100 g/ml or per portion).";

export const EU_GB_HEALTH_CLAIMS: AuthorisedClaim[] = [
  {
    nutrient: "Vitamin C",
    keywords: ["vitamin c", "ascorbic acid"],
    status: "authorised",
    claim:
      "Vitamin C contributes to the normal function of the immune system; contributes to normal collagen formation for the normal function of the skin; contributes to the protection of cells from oxidative stress; increases iron absorption.",
    conditions: NRV,
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Vitamin D",
    keywords: ["vitamin d", "cholecalciferol"],
    status: "authorised",
    claim:
      "Vitamin D contributes to the normal absorption/utilisation of calcium and phosphorus; contributes to the maintenance of normal bones and teeth; contributes to the normal function of the immune system.",
    conditions: NRV,
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Zinc",
    keywords: ["zinc"],
    status: "authorised",
    claim:
      "Zinc contributes to the normal function of the immune system; contributes to the maintenance of normal skin, hair and nails.",
    conditions: NRV,
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Calcium",
    keywords: ["calcium"],
    status: "authorised",
    claim: "Calcium is needed for the maintenance of normal bones and teeth.",
    conditions: NRV,
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Iron",
    keywords: ["iron"],
    status: "authorised",
    claim:
      "Iron contributes to the reduction of tiredness and fatigue; contributes to normal formation of red blood cells and haemoglobin.",
    conditions: NRV,
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Biotin",
    keywords: ["biotin", "vitamin b7"],
    status: "authorised",
    claim: "Biotin contributes to the maintenance of normal hair, skin and mucous membranes.",
    conditions: NRV,
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Niacin",
    keywords: ["niacin", "vitamin b3", "nicotinamide"],
    status: "authorised",
    claim: "Niacin contributes to the maintenance of normal skin and mucous membranes.",
    conditions: NRV,
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Collagen (oral)",
    keywords: ["collagen"],
    status: "non_authorised",
    claim:
      "Collagen has NO authorised health claim in the EU/GB register. Any skin/joint/anti-ageing health claim attributed to oral collagen is unlawful.",
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Hyaluronic acid (oral)",
    keywords: ["hyaluronic acid", "hyaluronan"],
    status: "non_authorised",
    claim:
      "Oral hyaluronic acid has NO authorised health claim. Skin-hydration or anti-ageing health claims for it are unlawful.",
    register: "EU",
    source: SOURCE,
  },
  {
    nutrient: "Nicotinamide riboside / NAD+ precursors",
    keywords: ["nicotinamide riboside", "nad+", "nad precursor", "nmn"],
    status: "non_authorised",
    claim:
      "NR / NAD+ precursors have NO authorised health claim (and are novel foods). Longevity/energy/cellular health claims are unlawful without authorisation.",
    register: "EU",
    source: SOURCE,
  },
];

// Find register entries whose nutrient is mentioned in the copy. Deterministic
// keyword match — code answers "is this on the register", not the model.
export function matchRegisterEntries(text: string): AuthorisedClaim[] {
  const t = (text || "").toLowerCase();
  return EU_GB_HEALTH_CLAIMS.filter((e) => e.keywords.some((k) => t.includes(k))).slice(0, 12);
}

// A prompt block injecting the matched register entries as the authoritative
// source, so the model grounds health-claim findings in the real register wording.
// Market-aware: attributes the EU Register, the GB Register, or both, and tells
// the model which to cite. The GB register mirrors the EU one for these
// established authorisations; GB-specific divergences come from the full load.
export function registerContextBlock(markets: MarketKey[], text: string): string | null {
  // EU members (EU, SE) apply the EU Register; Norway (EEA) applies it too;
  // the UK uses the GB Register (a mirror); Switzerland has its own permitted-
  // claims list (also mirrors the EU list for vitamins/minerals).
  const euStyle = markets.includes("EU") || markets.includes("SE") || markets.includes("NO");
  const uk = markets.includes("UK");
  const ch = markets.includes("CH");
  if (!euStyle && !uk && !ch) return null;

  const entries = matchRegisterEntries(text);
  if (entries.length === 0) return null;

  const labels: string[] = [];
  if (euStyle) labels.push("EU Register");
  if (uk) labels.push("GB Register");
  if (ch) labels.push("Swiss permitted-claims list");
  const registerName = labels.join(" / ");
  const citeAs = labels.map((l) => `"${l}"`).join(" and/or ");

  const lines = entries.map((e) =>
    e.status === "authorised"
      ? `- ${e.nutrient} — AUTHORISED: "${e.claim}"${e.conditions ? ` (${e.conditions})` : ""}`
      : `- ${e.nutrient} — NOT ON THE REGISTER: ${e.claim}`,
  );

  return (
    `RELEVANT ${registerName.toUpperCase()} HEALTH-CLAIMS ENTRIES (authoritative source for these nutrients — ` +
    "a health claim is lawful only if it matches an AUTHORISED entry's meaning without strengthening it; " +
    "an ingredient marked NOT ON THE REGISTER carries no permitted health claim). " +
    (labels.length > 1
      ? "These registers/lists mirror one another for these established authorisations. "
      : "") +
    `When a finding relies on one of these, cite ${citeAs} in legal_basis:\n` +
    lines.join("\n")
  );
}
