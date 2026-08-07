import type { CategoryKey, MarketKey } from "./contract.js"; // type-only imports (stripped at runtime)

// US source-grounding. The US has no single "authorised health-claims register"
// like the EU/GB one; the authoritative anchors are:
//   1. the DSHEA structure/function rule + the exact mandatory FDA disclaimer,
//   2. the finite list of FDA AUTHORIZED health claims (21 CFR 101.x),
//   3. the California Prop 65 chemical list.
// This is a CURATED SEED of each — load the full FDA authorized/qualified claim
// list and the OEHHA Prop 65 list via scripts/ingest-registers.md before relying
// on these in production.

// The exact, FDA-mandated structure/function claim disclaimer.
export const DSHEA_DISCLAIMER =
  "This statement has not been evaluated by the Food and Drug Administration. This product is not intended to diagnose, treat, cure, or prevent any disease.";

interface FdaClaim {
  topic: string;
  keywords: string[];
  relationship: string;
  source: string;
}

export const FDA_AUTHORISED_CLAIMS: FdaClaim[] = [
  {
    topic: "Calcium/vitamin D & osteoporosis",
    keywords: ["osteoporosis", "bone density", "bone health", "bone strength", "calcium", "vitamin d"],
    relationship:
      "Authorized: adequate calcium and vitamin D throughout life may reduce the risk of osteoporosis. Model wording and eligibility conditions apply.",
    source: "FDA authorized health claim (21 CFR 101.72)",
  },
  {
    topic: "Folate & neural tube defects",
    keywords: ["folate", "folic acid", "neural tube", "birth defect"],
    relationship:
      "Authorized: adequate folate may reduce a woman's risk of having a child with a brain or spinal-cord neural tube defect.",
    source: "FDA authorized health claim (21 CFR 101.79)",
  },
  {
    topic: "Sodium & hypertension",
    keywords: ["sodium", "low salt", "blood pressure", "hypertension"],
    relationship: "Authorized: diets low in sodium may reduce the risk of high blood pressure.",
    source: "FDA authorized health claim (21 CFR 101.74)",
  },
  {
    topic: "Saturated fat/cholesterol & heart disease",
    keywords: ["cholesterol", "saturated fat", "heart disease", "coronary", "cardiovascular", "heart health"],
    relationship:
      "Authorized: diets low in saturated fat and cholesterol may reduce the risk of coronary heart disease.",
    source: "FDA authorized health claim (21 CFR 101.75)",
  },
  {
    topic: "Soluble fiber (oats/psyllium) & heart disease",
    keywords: ["soluble fiber", "soluble fibre", "beta-glucan", "oat bran", "psyllium"],
    relationship:
      "Authorized: soluble fiber from whole oats/psyllium, as part of a low-fat diet, may reduce heart-disease risk at specified daily amounts.",
    source: "FDA authorized health claim (21 CFR 101.81)",
  },
  {
    topic: "Plant sterols/stanols & heart disease",
    keywords: ["plant sterol", "phytosterol", "stanol"],
    relationship:
      "Authorized: plant sterol/stanol esters may reduce heart-disease risk at specified intakes.",
    source: "FDA authorized health claim (21 CFR 101.83)",
  },
];

// A curated subset of frequently-relevant California Prop 65 listed substances.
export const PROP65_CHEMICALS = [
  "lead",
  "cadmium",
  "arsenic",
  "mercury",
  "bisphenol a",
  "bpa",
  "acrylamide",
  "titanium dioxide",
];

// Injected when US is a selected market, so US findings ground in the real DSHEA
// rule / FDA authorized-claim list / Prop 65 list rather than the model's memory.
export function usContextBlock(
  markets: MarketKey[],
  text: string,
  category: CategoryKey,
): string | null {
  if (!markets.includes("US")) return null;
  const t = (text || "").toLowerCase();
  const parts: string[] = [];

  if (category === "food_supplement" || category === "food") {
    parts.push(
      "US / FDA (DSHEA) — authoritative: structure/function claims are permitted WITHOUT pre-approval, " +
        "but the marketing must carry the mandatory FDA disclaimer and the claim must be notified to FDA. " +
        `Exact required disclaimer text: "${DSHEA_DISCLAIMER}". ` +
        "Any claim to treat, cure, prevent, mitigate or diagnose a disease (or that names a disease) is a " +
        "PROHIBITED disease claim that makes the product an unapproved drug. Doctor endorsements are not per se " +
        "banned in the US but must be truthful, substantiated, and disclose material connections.",
    );
  }

  const claims = FDA_AUTHORISED_CLAIMS.filter((c) => c.keywords.some((k) => t.includes(k)));
  if (claims.length > 0) {
    parts.push(
      "RELEVANT FDA AUTHORIZED HEALTH CLAIMS (a disease-risk-reduction claim is lawful only if it matches one " +
        "of these authorized claims and its required wording; otherwise it is a prohibited disease claim):\n" +
        claims.map((c) => `- ${c.topic}: ${c.relationship} [${c.source}]`).join("\n"),
    );
  }

  const chems = PROP65_CHEMICALS.filter((k) => t.includes(k));
  if (chems.length > 0) {
    parts.push(
      `CALIFORNIA PROP 65: the copy/ingredients mention ${chems.join(", ")} — on the Prop 65 list; a warning ` +
        "is required for California sales if present above safe-harbour levels.",
    );
  }

  parts.push(
    'When a finding relies on the above, cite "FDA / DSHEA", "FDA authorized health claim", or ' +
      '"California Prop 65" in legal_basis as appropriate.',
  );

  return parts.join("\n\n");
}
