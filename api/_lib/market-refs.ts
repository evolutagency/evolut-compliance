import type { CategoryKey, MarketKey } from "./contract.js"; // type-only imports (stripped at runtime)

// Authoritative reference blocks injected per market, so findings ground in the
// exact governing rules rather than the model's memory. Same approach as the US
// DSHEA block: real rule text as authoritative context, plus a few deterministic
// checks (Norwegian botanical/dose flags, Canadian NPN-gap detection).

const BOTANICAL_MEDICINES_NO = ["ginkgo", "valerian"];

function norwayBlock(t: string): string {
  const botanicals = BOTANICAL_MEDICINES_NO.filter((b) => t.includes(b));
  const doseFlag = /vitamin\s*d/.test(t)
    ? " The copy mentions vitamin D — the Norwegian adult maximum is 80 µg/day (Annex 1); flag any stated dose for verification."
    : "";
  const botFlag = botanicals.length
    ? ` The copy mentions ${botanicals.join(", ")}, which is/are classified as a MEDICINE in Norway (not a supplement ingredient) — flag it.`
    : "";
  return (
    "NORWAY (EEA) — authoritative: EU health-claims rules apply via the EEA, plus national additions. " +
    "Vitamin/mineral maximum daily doses are set in kosttilskuddforskriften Annex 1 (e.g. vitamin D max 80 µg/day for adults); " +
    "several limits are temporarily suspended pending EU harmonisation, so treat a specific stated dose as NEEDS_CONTEXT to verify " +
    "against the current Annex 1. 'Other substances' (novel actives such as NR or oral hyaluronic acid) require Norwegian " +
    "notification/authorisation. Several botanicals sold freely in the EU — including Ginkgo biloba and valerian — are classified " +
    "as MEDICINES in Norway. Norwegian-language labelling is required." +
    doseFlag +
    botFlag +
    " Cite 'kosttilskuddforskriften' or 'Norwegian Annex 1' as appropriate."
  );
}

function switzerlandBlock(): string {
  return (
    "SWITZERLAND (not EU/EEA) — authoritative: health claims must be on the Swiss permitted-claims list (FDHA food information " +
    "ordinance) or individually authorised by the FSVO; EU authorisation does NOT carry over, and novel foods need their own Swiss " +
    "authorisation. Pricing follows PBV Art. 16 (amended 1 Jan 2025): a strikethrough / self-comparison price is lawful only under " +
    "EITHER the half-duration rule (promo at most half as long as the reference price was actually charged, capped at 2 months) OR " +
    "the 30-day rule (reference price genuinely applied for ≥30 consecutive days immediately before). Switzerland has NO general " +
    "statutory 14-day online withdrawal right — copy must not promise an 'EU 14-day right' to Swiss customers. Consumer prices in CHF; " +
    "optional surcharges need explicit opt-in. Cite 'PBV Art. 16', 'UWG', or 'Swiss permitted-claims list' as appropriate."
  );
}

function canadaBlock(t: string, category: CategoryKey): string {
  const hasNpn = /\bnpn\s*[:#]?\s*\d{6,10}\b/.test(t);
  const npnGap =
    (category === "food_supplement" || category === "food") && !hasNpn
      ? " No NPN number appears in this copy — flag the pre-market licence requirement as a page-level gap."
      : "";
  return (
    "CANADA — authoritative: supplements are Natural Health Products. A pre-market Health Canada product licence (NPN) is required " +
    "before sale, and ONLY the claims approved in that licence may be made (Food and Drugs Act). Any health claim without an NPN, or " +
    "any claim beyond the licence, is unlawful." +
    npnGap +
    " Competition Act: 'was/now' claims must pass the volume test (substantial volume actually sold at the reference price) or the " +
    "time test (offered in good faith for a substantial period); drip pricing (mandatory fees omitted from the headline price) is " +
    "deceptive; performance claims need adequate & proper testing done BEFORE the claim. Quebec: French-language requirements for " +
    "labels, websites and advertising (Charter of the French Language / Bill 96) — flag campaigns reaching Quebec. CASL governs " +
    "email/SMS consent. Cite 'NPN / Food and Drugs Act', 'Competition Act', or 'Bill 96' as appropriate."
  );
}

function swedenBlock(): string {
  return (
    "SWEDEN (EU member) — authoritative: the full EU baseline applies (health claims via the EU Register). Sweden deliberately has " +
    "NO national supplement notification and NO national vitamin/mineral maximum limits. Enforcement is via the Marketing Control Act " +
    "(marknadsföringslagen, Konsumentverket/KO), with strict practice on pricing and aggressive marketing, and Sweden is among the " +
    "strictest EU regimes on advertising directed at or appealing to children — flag child-directed creative. Swedish-language " +
    "labelling is required; Läkemedelsverket classifies some botanicals as medicines. Cite 'Marketing Control Act' or 'EU Register' " +
    "as appropriate."
  );
}

// Returns the authoritative reference block(s) for the selected NO/CH/CA/SE
// markets. EU/UK/US are grounded by registers.ts and us-claims.ts respectively.
export function marketRefBlocks(
  markets: MarketKey[],
  text: string,
  category: CategoryKey,
): string[] {
  const t = (text || "").toLowerCase();
  const blocks: string[] = [];
  if (markets.includes("NO")) blocks.push(norwayBlock(t));
  if (markets.includes("CH")) blocks.push(switzerlandBlock());
  if (markets.includes("CA")) blocks.push(canadaBlock(t, category));
  if (markets.includes("SE")) blocks.push(swedenBlock());
  return blocks;
}
