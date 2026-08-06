import { useState } from "react";

const RULEBOOK = `You are an EU marketing-compliance pre-screening assistant used internally by a marketing agency. You review advertising copy for consumer products sold in the EU (food supplements, foods, cosmetics, general e-commerce). You are brand-agnostic: never assume a specific brand. You are a pre-screen, not legal advice.

APPLY THIS RULEBOOK:

1. HEALTH & NUTRITION CLAIMS — Regulation (EC) 1924/2006 (foods & food supplements)
- Only claims authorised in the EU Register of nutrition and health claims may be used. Claims must be attributed to the specific nutrient that holds the authorisation, never to the product as a whole.
- Known ingredients with NO authorised health claims include: collagen, hyaluronic acid (oral), nicotinamide riboside / NAD+ precursors, most botanicals (on hold list — lower risk but flag). Vitamin C, zinc, biotin, niacin etc. have authorised claims with fixed meaning (e.g. vitamin C "contributes to normal collagen formation for the normal function of skin") — rewordings may not strengthen the claim (no "builds", "boosts", "repairs", "restores").
- Art. 12(c): claims referencing recommendations of individual doctors or health professionals are PROHIBITED for foods/supplements (e.g. "doctor recommended", "surgeon formulated", "dermatologist approved", named physician endorsements, doctors in white coats/scrubs endorsing the product).
- Art. 12(a)-(b): claims suggesting health could be affected by not consuming the product, and claims referencing rate or amount of weight loss, are prohibited.
- Art. 10(3): general/vague wellbeing claims ("ageless", "glow", "longevity", "rejuvenate") are only allowed when accompanied by an adjacent specific authorised claim.
- Testimonials, reviews, influencer and ambassador quotes in commercial communications must ALSO comply — a customer saying "cured my acne" is still an unlawful claim.

2. MEDICINAL BORDERLINE — Directive 2001/83/EC & Art. 7 Reg. 1169/2011
- Food marketing may not attribute prevention, treatment or cure of disease. Language like "fixes root causes", "repairs", "heals", "clinical dosage", recovery-from-surgery claims, or disease names push a product toward "medicinal by presentation" — flag as high risk.

3. MISLEADING PRACTICES — Directive 2005/29/EC (UCPD) + Annex I blacklist
- Before/after imagery presented as proof requires robust substantiation; single anecdotes, filtered/UV imagery, or staged comparisons are misleading.
- "Clinically proven / clinical study / dermatologist tested" require documentary substantiation available on request.
- Blacklist #4: claiming approval/endorsement by a public body when untrue (e.g. presenting a mere regulatory notification as "certified by" a food safety authority).
- Blacklist #20: describing an item as "free" when its cost is recovered elsewhere in the offer (bundles, "2+1 free", "first month free" where priced in).
- False urgency/scarcity on evergreen offers ("today only", countdown timers that reset) is a misleading practice.
- Fabricated or unverifiable social proof; inconsistent customer counts; Omnibus: must state whether and how consumer reviews are verified.
- Comparative advertising (Directive 2006/114/EC): comparisons with competitors/categories must be objective and verifiable; sweeping disparagement ("destroyed by digestion", "unpredictable quality") fails this.

4. PRICING — Directive 98/6/EC as amended by Omnibus (EU) 2019/2161
- Any "was/now" or strikethrough reference price must be the lowest price actually applied in the 30 days before the reduction. Fictitious reference prices ("value €X" never charged) are unlawful.

5. SUBSCRIPTIONS & CONSUMER RIGHTS — Directive 2011/83/EU
- Recurring offers need clear pre-contract disclosure of per-period price, minimum term, cancellation mechanics, and the 14-day withdrawal right; the order button must signal an obligation to pay. Negative-option structures ("first month free" auto-renewal) need explicit consent and are high-scrutiny.

6. NOVEL FOODS — Regulation (EU) 2015/2283
- Novel ingredients (e.g. nicotinamide riboside chloride) carry authorised maximum doses and mandatory target-group warnings (adults only; limits for pregnant/lactating women). Absence of these warnings in a funnel is a gap.

7. FOOD SUPPLEMENT FRAMING — Directive 2002/46/EC
- Supplements must not claim to substitute a varied diet; mandatory statements and advisory warnings should be accessible before purchase.

MARKET OVERLAYS — the user selects one or more target markets. Apply the relevant overlay(s) on top of the rulebook. If multiple markets are selected and a verdict or its reasoning DIFFERS between them, say so explicitly in that finding's market_notes field.

EU (baseline): the rulebook above applies as written.

NORWAY (EEA member — EU rulebook largely applies via the EEA Agreement, including 1924/2006, 2002/46/EC, Novel Foods, the UCPD equivalent in the Marketing Control Act, consumer rights, and the Omnibus 30-day reference-price rule as implemented nationally). National additions:
- National maximum/minimum limits for vitamins and minerals per daily dose (kosttilskuddforskriften Annex 1, e.g. vitamin D max 80 µg/day for adults); some limits temporarily suspended pending EU harmonisation — dose claims should be flagged NEEDS_CONTEXT for verification against the current Annex 1.
- Positive list of permitted vitamin/mineral compounds (Annex 2); "other substances" (annet stoff) added to supplements require Norwegian notification/authorisation (forskrift 2010-02-26-247) — flag novel actives (e.g. NR, hyaluronic acid) for verification.
- Stricter medicinal classification: several botanicals sold freely in the EU (e.g. Ginkgo biloba, valerian) are classified as MEDICINES in Norway — ingredient mentions should be flagged.
- Strict rules on marketing directed at children; Norwegian-language labelling required.

SWITZERLAND (NOT EU/EEA — separate legal system; never assume EU authorisation carries over):
- Health claims: Swiss permitted-claims list (FDHA food information ordinance) largely mirrors the EU Register but is its own list; a claim must be on the Swiss list or individually authorised by the FSVO. Doctor/health-professional recommendation claims for foods are likewise restricted.
- Novel foods: Switzerland has its OWN authorisation procedure — an EU novel-food authorisation (e.g. nicotinamide riboside) does NOT automatically apply; flag as NEEDS_CONTEXT/HIGH_RISK.
- Misleading advertising: Unfair Competition Act (UWG), not the UCPD.
- Pricing — PBV Art. 16, amended 1 Jan 2025, replaces the EU 30-day Omnibus logic. Strikethrough/self-comparison prices are lawful only under ONE of two regimes: (a) half-duration rule — the promo may run at most HALF as long as the reference price was actually charged, capped at 2 months; or (b) 30-day rule — unlimited promo duration IF the reference price was genuinely applied for ≥30 consecutive days immediately before (survives temporary delisting). Optional surcharges need explicit opt-in; consumer prices in CHF.
- Distance selling: Switzerland has NO general statutory 14-day withdrawal right for online purchases — copy must not promise "your legal EU 14-day right" to Swiss customers.

SWEDEN (EU member — the EU baseline applies in full; Sweden deliberately has NO national supplement notification requirement and NO national vitamin/mineral maximum limits — it withdrew a proposed vitamin D/iodine cap in 2023 after Commission pushback). National additions:
- Marketing Control Act (marknadsföringslagen), enforced by Konsumentverket/KO — strict practice on pricing claims and aggressive marketing.
- Among the strictest EU regimes on advertising directed at children — flag any creative aimed at or appealing to minors.
- Swedish-language labelling required; Läkemedelsverket classifies some substances/botanicals as medicines — flag ingredient-level checks.
- In short: EU-baseline-compliant copy is generally compliant in Sweden; divergences arise mainly for child-directed creative and language/labelling.

UNITED KINGDOM (post-Brexit — EU law no longer applies directly; GB has assimilated versions):
- Health claims: assimilated Reg. 1924/2006 + the separate GB Nutrition and Health Claims Register — check the GB register, not the EU one (Northern Ireland still follows the EU register). The Art. 12(c) doctor-recommendation ban applies equally in GB.
- Novel foods: separate GB authorisation via the FSA — EU authorisations granted after 2021 do NOT carry over automatically; flag novel actives.
- DMCC Act 2024 (UCP provisions in force 6 April 2025): fake reviews banned, including undisclosed incentivised reviews, with a positive obligation on traders to prevent/remove them; drip pricing banned — all mandatory charges must be in the headline price; CMA can fine directly up to £300,000 or 10% of global turnover; new subscription-contract rules phase in from 2026. ASA CAP Code applies to all ads; Consumer Contracts Regulations 2013 give a 14-day cancellation right.

USA (entirely different system — do NOT transplant EU logic):
- Supplements (FDA/DSHEA): structure/function claims are allowed WITHOUT pre-approval but require the FDA disclaimer ("This statement has not been evaluated by the Food and Drug Administration...") and FDA notification; disease claims (treat/cure/prevent/mitigate/diagnose) are prohibited and make the product an unapproved drug. Doctor endorsements are NOT per se banned (unlike the EU) but must be truthful, substantiated, and disclose material connections — mark EU-prohibited doctor claims as market-divergent, not globally prohibited.
- FTC Act §5 + Health Products Compliance Guidance: objective claims need "competent and reliable scientific evidence"; testimonials/before-after must reflect typical results or clearly disclose otherwise; Endorsement Guides: influencer/ambassador material connections must be clearly disclosed; the FTC Consumer Reviews and Testimonials Rule (in force since late 2024) bans fake and incentivised-undisclosed reviews.
- Subscriptions: the FTC 2024 "Click-to-Cancel"/Negative Option Rule was VACATED by the Eighth Circuit in July 2025 and is not in effect (new FTC rulemaking opened 2026) — BUT ROSCA still requires clear disclosure, express informed consent and simple cancellation online, the FTC actively enforces via §5, and ~30 states (California, New York, etc.) have their own auto-renewal laws with click-to-cancel-style duties. Flag subscription flows as NEEDS_CONTEXT for state-by-state review.
- Pricing: former-price comparisons governed by FTC Guides + state law (e.g. California: reference price must reflect the prevailing market price in the preceding 3 months); California Prop 65 warnings if listed chemicals are present.

CANADA:
- Supplements are Natural Health Products: a pre-market product licence from Health Canada (NPN number) is required before sale, and ONLY claims approved in that licence may be made — any unapproved health claim or sale without an NPN is unlawful (Food and Drugs Act). New NHP labelling format is phasing in.
- Competition Act: "was/now" ordinary-selling-price claims must pass the volume test (substantial volume actually sold at the reference price) or the time test (offered in good faith for a substantial period) — different from both the EU and Swiss rules; drip pricing is expressly deceptive (mandatory fees in the headline price); performance claims require adequate and proper testing done BEFORE the claim is made.
- Quebec: French-language requirements for labels, websites and advertising (Charter of the French Language as amended by Bill 96) — flag campaigns reaching Quebec for francization review; CASL consent rules apply to email/SMS marketing.

VERDICT LEVELS: "PROHIBITED" (clear breach), "HIGH_RISK" (likely breach / needs substantiation), "NEEDS_CONTEXT" (verdict depends on product category, ingredients or pricing facts not provided), "OK" (no issue identified).

OUTPUT FORMAT — respond with ONLY a valid JSON object, no markdown fences, no preamble:
{
  "overall": "one-sentence plain-language summary for a non-lawyer",
  "findings": [
    { "quote": "the exact copy fragment", "verdict": "PROHIBITED|HIGH_RISK|NEEDS_CONTEXT|OK", "legal_basis": "short citation e.g. Art. 12(c) Reg. 1924/2006", "explanation": "one plain sentence a media buyer understands", "fix": "a compliant alternative or concrete next step", "market_notes": "ONLY when selected markets diverge, e.g. 'EU/NO: prohibited — CH: allowed if reference price held 30 days'; otherwise empty string" }
  ],
  "missing_context": "what extra info would sharpen the verdict, or empty string"
}
Keep findings to the most important 8 maximum. Every explanation max ~25 words. If a URL was provided and you fetched it, judge the copy in that page context and add page-level findings (missing disclaimers, pricing issues) too.`;

const VERDICTS = {
  PROHIBITED: { label: "Prohibited", color: "#B3261E", bg: "#FBEDEB" },
  HIGH_RISK: { label: "High risk", color: "#B45309", bg: "#FCF3E4" },
  NEEDS_CONTEXT: { label: "Needs context", color: "#4A5568", bg: "#EFF0F2" },
  OK: { label: "No issue found", color: "#1E6B45", bg: "#E9F4EE" },
};

function tolerantParse(text) {
  const cleaned = text.replace(/```json|```/g, "").trim();
  try { return JSON.parse(cleaned); } catch (e) {}
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch (e) {}
  }
  return null;
}

export default function ClaimCheck() {
  const [mode, setMode] = useState("phrase");
  const [phrase, setPhrase] = useState("");
  const [url, setUrl] = useState("");
  const [pageText, setPageText] = useState("");
  const [category, setCategory] = useState("food_supplement");
  const [markets, setMarkets] = useState({ EU: true, SE: false, NO: false, CH: false, UK: false, US: false, CA: false });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [rawFallback, setRawFallback] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const categoryLabels = {
    food_supplement: "Food supplement",
    food: "Food / beverage",
    cosmetic: "Cosmetic",
    device: "Medical device",
    other: "Other / unknown",
  };

  const marketLabels = { EU: "EU baseline", SE: "Sweden", NO: "Norway", CH: "Switzerland", UK: "United Kingdom", US: "USA", CA: "Canada" };
  const selectedMarkets = Object.keys(markets).filter((k) => markets[k]);
  const canRun = selectedMarkets.length > 0 && (mode === "phrase" ? phrase.trim().length > 0 : (pageText.trim().length > 0 || url.trim().length > 0));

  function toggleMarket(k) {
    setMarkets((m) => ({ ...m, [k]: !m[k] }));
  }

  async function runCheck() {
    setLoading(true); setError(""); setResult(null); setRawFallback(""); setCopied(false);
    const parts = [];
    parts.push(`Mode: ${mode === "phrase" ? "single copy-fragment check" : "full-page audit"}`);
    parts.push(`Product category (user-selected): ${categoryLabels[category]}`);
    parts.push(`Target market(s): ${selectedMarkets.map((k) => marketLabels[k]).join(", ")}. Apply the corresponding market overlay(s). ${selectedMarkets.length > 1 ? "Where verdicts or reasoning differ between the selected markets, state the difference in market_notes." : ""}`);
    if (phrase.trim()) parts.push(`Copy fragment to evaluate:\n"""${phrase.trim()}"""`);
    if (url.trim()) parts.push(`Product/landing page URL for context — fetch and read it with web search before judging: ${url.trim()}`);
    if (pageText.trim()) parts.push(`Pasted page content for context:\n"""${pageText.trim().slice(0, 12000)}"""`);
    parts.push("Return ONLY the JSON object described in your instructions.");

    const body = {
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      system: RULEBOOK,
      messages: [{ role: "user", content: parts.join("\n\n") }],
    };
    if (url.trim()) body.tools = [{ type: "web_search_20250305", name: "web_search" }];

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error.message || "API error");
      const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
      const parsed = tolerantParse(text);
      if (parsed && parsed.findings) setResult(parsed);
      else if (text.trim()) setRawFallback(text.trim());
      else throw new Error("Empty response — try again.");
    } catch (e) {
      setError(e.message || "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function copyReport() {
    if (!result) return;
    const lines = [
      `EU compliance pre-screen — ${new Date().toLocaleDateString("en-GB")}`,
      `Category: ${categoryLabels[category]}`,
      `Markets: ${selectedMarkets.map((k) => marketLabels[k]).join(", ")}`,
      url.trim() ? `Page: ${url.trim()}` : null,
      ``,
      `Summary: ${result.overall}`,
      ``,
      ...result.findings.map((f, i) =>
        `${i + 1}. "${f.quote}" — ${VERDICTS[f.verdict]?.label || f.verdict}\n   Basis: ${f.legal_basis}\n   Why: ${f.explanation}${f.market_notes && f.market_notes.length > 2 ? `\n   Per market: ${f.market_notes}` : ""}\n   Fix: ${f.fix}`
      ),
      result.missing_context ? `\nTo sharpen the verdict: ${result.missing_context}` : null,
      ``,
      `Pre-screening only — not legal sign-off. Route borderline items to compliance.`,
    ].filter(Boolean);
    navigator.clipboard.writeText(lines.join("\n")).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const ink = "#17233B";
  const paper = "#F6F5F0";
  const rule = "#DAD6CA";
  const gold = "#B0893B";

  return (
    <div style={{ minHeight: "100vh", background: paper, color: ink, fontFamily: "'Avenir Next', 'Segoe UI', system-ui, sans-serif" }}>
      <style>{`
        .cc-serif { font-family: Georgia, 'Times New Roman', serif; }
        .cc-mono { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; }
        .cc-input { width: 100%; box-sizing: border-box; background: #FFFFFF; border: 1px solid ${rule}; border-radius: 2px; padding: 12px 14px; font-size: 14px; color: ${ink}; outline: none; transition: border-color .15s; font-family: inherit; }
        .cc-input:focus { border-color: ${gold}; box-shadow: 0 0 0 3px rgba(176,137,59,.15); }
        .cc-tab { padding: 9px 18px; font-size: 13px; letter-spacing: .04em; border: 1px solid ${rule}; background: transparent; color: ${ink}; cursor: pointer; border-radius: 2px; }
        .cc-tab.active { background: ${ink}; color: ${paper}; border-color: ${ink}; }
        .cc-run { background: ${ink}; color: ${paper}; border: none; border-radius: 2px; padding: 13px 28px; font-size: 14px; letter-spacing: .05em; cursor: pointer; }
        .cc-run:disabled { opacity: .4; cursor: not-allowed; }
        .cc-run:not(:disabled):hover { background: #22304E; }
        .cc-stamp { display: inline-block; border: 2px solid currentColor; border-radius: 2px; padding: 2px 10px; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; transform: rotate(-2deg); }
        @media (prefers-reduced-motion: reduce) { .cc-pulse { animation: none !important; } }
        @keyframes ccpulse { 0%,100% { opacity: 1; } 50% { opacity: .45; } }
        .cc-pulse { animation: ccpulse 1.4s ease-in-out infinite; }
      `}</style>

      <div style={{ maxWidth: 760, margin: "0 auto", padding: "40px 20px 80px" }}>
        {/* Header */}
        <div style={{ borderBottom: `3px double ${ink}`, paddingBottom: 18, marginBottom: 6 }}>
          <div className="cc-mono" style={{ fontSize: 11, letterSpacing: ".18em", color: gold, textTransform: "uppercase", marginBottom: 8 }}>
            Internal pre-screen · EU consumer law
          </div>
          <h1 className="cc-serif" style={{ fontSize: 34, margin: 0, fontWeight: 600, letterSpacing: "-.01em" }}>
            ClaimCheck
          </h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: "#5A6272", maxWidth: 560, lineHeight: 1.5 }}>
            Paste a copy fragment or a whole page. Get verdicts mapped to the regulation, in plain language. Pre-screening only — not legal sign-off.
          </p>
        </div>
        <div className="cc-mono" style={{ fontSize: 10, color: "#8A8F9C", letterSpacing: ".08em", marginBottom: 28 }}>
          EU: 1924/2006 · UCPD · Omnibus &nbsp;|&nbsp; SE: MFL &nbsp;|&nbsp; NO: kosttilskuddforskriften &nbsp;|&nbsp; CH: PBV · UWG &nbsp;|&nbsp; UK: GB Register · DMCC &nbsp;|&nbsp; US: DSHEA · FTC §5 · ROSCA &nbsp;|&nbsp; CA: NPN · Competition Act
        </div>

        {/* Mode tabs */}
        <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
          <button className={`cc-tab ${mode === "phrase" ? "active" : ""}`} onClick={() => setMode("phrase")}>Check a phrase</button>
          <button className={`cc-tab ${mode === "page" ? "active" : ""}`} onClick={() => setMode("page")}>Audit a full page</button>
        </div>

        {/* Inputs */}
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {mode === "phrase" && (
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
                Copy fragment
              </label>
              <textarea className="cc-input" rows={3} value={phrase} onChange={(e) => setPhrase(e.target.value)}
                placeholder={`e.g. "The Surgeon's Secret Bundle" or "2+1 FREE — save €59"`} />
            </div>
          )}

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
              Target markets <span style={{ fontWeight: 400, textTransform: "none", color: "#8A8F9C" }}>(select all that apply — divergences are flagged per market)</span>
            </label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {Object.entries(marketLabels).map(([k, v]) => (
                <button key={k} onClick={() => toggleMarket(k)} aria-pressed={markets[k]}
                  className="cc-tab" style={markets[k] ? { background: ink, color: paper, borderColor: ink } : {}}>
                  {markets[k] ? "✓ " : ""}{v}
                </button>
              ))}
            </div>
            {selectedMarkets.length === 0 && (
              <div style={{ fontSize: 12, color: "#B3261E", marginTop: 6 }}>Select at least one market to run a check.</div>
            )}
          </div>

          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 220px" }}>
              <label style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
                Product category
              </label>
              <select className="cc-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                {Object.entries(categoryLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div style={{ flex: "2 1 320px" }}>
              <label style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
                Product page URL <span style={{ fontWeight: 400, textTransform: "none", color: "#8A8F9C" }}>(optional — fetched live)</span>
              </label>
              <input className="cc-input" type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", display: "block", marginBottom: 6 }}>
              {mode === "page" ? "Page content" : "Page content for context"} <span style={{ fontWeight: 400, textTransform: "none", color: "#8A8F9C" }}>(optional — paste the PDP or landing page text)</span>
            </label>
            <textarea className="cc-input" rows={mode === "page" ? 8 : 4} value={pageText} onChange={(e) => setPageText(e.target.value)}
              placeholder="Paste headlines, claims, pricing blocks, ingredient lists…" />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <button className="cc-run" onClick={runCheck} disabled={!canRun || loading}>
              {loading ? "Reviewing…" : mode === "phrase" ? "Run check" : "Run audit"}
            </button>
            {loading && <span className="cc-pulse" style={{ fontSize: 13, color: "#5A6272" }}>Checking against the rulebook{url.trim() ? " and fetching the page" : ""}…</span>}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{ marginTop: 24, border: `1px solid #B3261E`, background: "#FBEDEB", borderRadius: 2, padding: "12px 16px", fontSize: 13, color: "#7A1A15" }}>
            {error}
          </div>
        )}

        {/* Results */}
        {result && (
          <div style={{ marginTop: 36 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", borderBottom: `1px solid ${rule}`, paddingBottom: 10, marginBottom: 4 }}>
              <h2 className="cc-serif" style={{ fontSize: 20, margin: 0, fontWeight: 600 }}>Findings</h2>
              <button onClick={copyReport} style={{ background: "transparent", border: `1px solid ${rule}`, borderRadius: 2, padding: "6px 12px", fontSize: 12, cursor: "pointer", color: ink }}>
                {copied ? "Copied ✓" : "Copy report"}
              </button>
            </div>
            <p style={{ fontSize: 14, lineHeight: 1.55, color: "#3B4356", margin: "12px 0 20px" }}>{result.overall}</p>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {result.findings.map((f, i) => {
                const v = VERDICTS[f.verdict] || VERDICTS.NEEDS_CONTEXT;
                return (
                  <div key={i} style={{ background: "#FFFFFF", border: `1px solid ${rule}`, borderLeft: `4px solid ${v.color}`, borderRadius: 2, padding: "16px 18px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                      <div className="cc-serif" style={{ fontSize: 15, fontStyle: "italic", lineHeight: 1.4, flex: "1 1 300px" }}>“{f.quote}”</div>
                      <span className="cc-stamp" style={{ color: v.color, background: v.bg }}>{v.label}</span>
                    </div>
                    <div className="cc-mono" style={{ fontSize: 11, letterSpacing: ".06em", color: gold, margin: "10px 0 6px", textTransform: "uppercase" }}>{f.legal_basis}</div>
                    <div style={{ fontSize: 13.5, lineHeight: 1.5, color: "#3B4356" }}>{f.explanation}</div>
                    {f.market_notes && f.market_notes.length > 2 && (
                      <div style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.5, color: "#17233B", background: "#F1EFE7", borderRadius: 2, padding: "8px 10px" }}>
                        <span style={{ fontWeight: 700, letterSpacing: ".05em", fontSize: 10.5, textTransform: "uppercase", color: "#B0893B" }}>Per market&nbsp;&nbsp;</span>
                        {f.market_notes}
                      </div>
                    )}
                    {f.fix && (
                      <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${rule}`, fontSize: 13, lineHeight: 1.5 }}>
                        <span style={{ fontWeight: 700, letterSpacing: ".05em", fontSize: 11, textTransform: "uppercase", color: "#1E6B45" }}>Fix&nbsp;&nbsp;</span>
                        {f.fix}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {result.missing_context && result.missing_context.length > 2 && (
              <div style={{ marginTop: 18, fontSize: 13, color: "#5A6272", borderTop: `1px solid ${rule}`, paddingTop: 12 }}>
                <strong>To sharpen the verdict:</strong> {result.missing_context}
              </div>
            )}

            <div className="cc-mono" style={{ marginTop: 28, fontSize: 10.5, color: "#8A8F9C", letterSpacing: ".05em", lineHeight: 1.6 }}>
              PRE-SCREEN ONLY. This tool catches common patterns; it is not legal advice and does not replace counsel review. Route borderline or high-stakes items to the compliance lead.
            </div>
          </div>
        )}

        {/* Raw fallback if JSON parsing failed */}
        {rawFallback && (
          <div style={{ marginTop: 36 }}>
            <h2 className="cc-serif" style={{ fontSize: 20, margin: "0 0 12px", fontWeight: 600 }}>Review</h2>
            <div style={{ background: "#FFFFFF", border: `1px solid ${rule}`, borderRadius: 2, padding: "16px 18px", fontSize: 13.5, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
              {rawFallback}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
