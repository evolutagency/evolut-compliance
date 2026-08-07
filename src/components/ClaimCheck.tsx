import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { runCheck, fetchPage, sendToSlack } from "../lib/api";
import { buildReportText } from "../lib/report";
import {
  CATEGORY_LABELS,
  MARKET_LABELS,
  MARKET_INFO,
  MARKET_ORDER,
  type CategoryKey,
  type CheckResult,
  type MarketKey,
  type Mode,
} from "../lib/types";
import Logo from "./Logo";
import FindingCard from "./FindingCard";

const LS_MARKETS = "cc_markets";
const LS_CATEGORY = "cc_category";
const RULES_LAST_VERIFIED = "August 2026";

function loadMarkets(): Record<MarketKey, boolean> {
  const base = Object.fromEntries(MARKET_ORDER.map((k) => [k, k === "EU"])) as Record<
    MarketKey,
    boolean
  >;
  try {
    const saved = JSON.parse(localStorage.getItem(LS_MARKETS) || "null");
    if (saved && typeof saved === "object") {
      for (const k of MARKET_ORDER) if (k in saved) base[k] = Boolean(saved[k]);
    }
  } catch {
    /* ignore */
  }
  return base;
}

function loadCategory(): CategoryKey {
  const saved = localStorage.getItem(LS_CATEGORY);
  if (saved && saved in CATEGORY_LABELS) return saved as CategoryKey;
  return "food_supplement";
}

export default function ClaimCheck({ email }: { email: string }) {
  const [mode, setMode] = useState<Mode>("ad");
  const [phrase, setPhrase] = useState("");
  const [url, setUrl] = useState("");
  const [pageText, setPageText] = useState("");
  const [category, setCategory] = useState<CategoryKey>(loadCategory);
  const [markets, setMarkets] = useState<Record<MarketKey, boolean>>(loadMarkets);
  const [subscriptionFlag, setSubscriptionFlag] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusLine, setStatusLine] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [rawFallback, setRawFallback] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [slackState, setSlackState] = useState<"" | "sending" | "sent" | "error">("");
  const [rulebaseVersion, setRulebaseVersion] = useState("2026-08");
  const [infoOpen, setInfoOpen] = useState<MarketKey | null>(null);
  const [infoFlip, setInfoFlip] = useState(false);

  // Close an open market-info popover on any outside click. The "i" button and
  // the popover itself stopPropagation, so this only fires for clicks elsewhere.
  useEffect(() => {
    if (!infoOpen) return;
    const close = () => setInfoOpen(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [infoOpen]);

  useEffect(() => {
    localStorage.setItem(LS_MARKETS, JSON.stringify(markets));
  }, [markets]);
  useEffect(() => {
    localStorage.setItem(LS_CATEGORY, category);
  }, [category]);

  const selectedMarkets = MARKET_ORDER.filter((k) => markets[k]);
  const allSelected = selectedMarkets.length === MARKET_ORDER.length;
  const canRun =
    selectedMarkets.length > 0 &&
    (mode === "ad"
      ? phrase.trim().length > 0
      : pageText.trim().length > 0 || url.trim().length > 0);

  function toggleMarket(k: MarketKey) {
    setMarkets((m) => ({ ...m, [k]: !m[k] }));
  }
  function toggleSelectAll() {
    const next = !allSelected;
    setMarkets(
      Object.fromEntries(MARKET_ORDER.map((k) => [k, next])) as Record<MarketKey, boolean>,
    );
  }

  async function handleRun() {
    setLoading(true);
    setError("");
    setResult(null);
    setRawFallback("");
    setCopied(false);
    setSlackState("");
    setStatusLine("Checking against the rulebook…");

    try {
      let effectivePageText = pageText.trim();
      if (mode === "website" && url.trim() && !effectivePageText) {
        setStatusLine("Fetching and reading the page…");
        const page = await fetchPage(url.trim());
        effectivePageText = page.text;
        setPageText(page.text);
        setStatusLine(
          page.truncated
            ? `Read ${page.wordCount.toLocaleString()} words (truncated). Checking…`
            : "Checking against the rulebook…",
        );
      }

      const res = await runCheck({
        mode,
        phrase: mode === "ad" ? phrase.trim() || undefined : undefined,
        pageText: mode === "website" ? effectivePageText || undefined : undefined,
        url: mode === "website" ? url.trim() || undefined : undefined,
        category,
        markets: selectedMarkets,
        subscriptionFlag: mode === "website" ? subscriptionFlag : false,
      });

      setRulebaseVersion(res.rulebase_version);
      if (res.result && res.result.findings) setResult(res.result);
      else if (res.raw) setRawFallback(res.raw);
      else setError("Empty response — try again.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
      setStatusLine("");
    }
  }

  function report(): string {
    if (!result) return "";
    return buildReportText({
      result,
      category,
      markets: selectedMarkets,
      url: url.trim() || undefined,
    });
  }

  function copyReport() {
    const text = report();
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function handleSlack() {
    const text = report();
    if (!text) return;
    setSlackState("sending");
    try {
      await sendToSlack(text);
      setSlackState("sent");
      setTimeout(() => setSlackState(""), 2500);
    } catch {
      setSlackState("error");
      setTimeout(() => setSlackState(""), 3000);
    }
  }

  function mailtoHref(): string {
    const subject = `Compliance check pre-screen — ${selectedMarkets.join(", ")}`;
    return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(report())}`;
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  return (
    <>
      {/* Top bar */}
      <div className="kf-top">
        <div className="kf-brandmark">
          <Logo />
          <div>
            <div className="kf-wordmark">Evolut</div>
            <div className="kf-sub">CRM · Compliance</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span className="kf-updated">{email}</span>
          <button className="kf-btn kf-btn-ghost kf-btn-sm" onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>

      <div className="kf-shell" style={{ maxWidth: 760 }}>
        {/* Header */}
        <div style={{ paddingTop: 22 }}>
          <div className="kf-eyebrow">Internal pre-screen</div>
          <h1 className="kf-h1 serif">Compliance check</h1>
          <p className="kf-lead">
            Paste a copy fragment or a whole page. Get verdicts mapped to the regulation, in plain
            language. Pre-screening only - not legal sign-off.
          </p>
          <div className="cc-legalstrip">
            EU: 1924/2006 · UCPD · Omnibus &nbsp;|&nbsp; SE: MFL &nbsp;|&nbsp; NO:
            kosttilskuddforskriften &nbsp;|&nbsp; CH: PBV · UWG &nbsp;|&nbsp; UK: GB Register · DMCC
            &nbsp;|&nbsp; US: DSHEA · FTC §5 · ROSCA &nbsp;|&nbsp; CA: NPN · Competition Act
          </div>
        </div>

        {/* Mode tabs */}
        <div className="kf-tabs">
          <button
            className={`kf-tab ${mode === "ad" ? "on" : ""}`}
            onClick={() => setMode("ad")}
          >
            Ad copy check
          </button>
          <button
            className={`kf-tab ${mode === "website" ? "on" : ""}`}
            onClick={() => setMode("website")}
          >
            Website copy check
          </button>
        </div>

        {/* Inputs */}
        <div style={{ display: "flex", flexDirection: "column", gap: 30 }}>
          {mode === "ad" && (
            <div>
              <div className="kf-flabel">Ad copy</div>
              <textarea
                className="kf-bigarea"
                style={{ minHeight: 96 }}
                value={phrase}
                onChange={(e) => setPhrase(e.target.value)}
                placeholder={`e.g. "The Surgeon's Secret Bundle" or "2+1 FREE - save €59"`}
              />
            </div>
          )}

          <div>
            <div className="kf-flabel">
              Target markets{" "}
              <span style={{ fontWeight: 400, textTransform: "none", color: "var(--faint)" }}>
                (select all that apply - divergences are flagged per market)
              </span>
            </div>
            <div className="kf-multi">
              {MARKET_ORDER.map((k) => (
                <div
                  key={k}
                  className={`cc-market ${infoOpen === k && infoFlip ? "flip" : ""}`}
                >
                  <button
                    className={`kf-tag ${markets[k] ? "on" : ""}`}
                    aria-pressed={markets[k]}
                    onClick={() => toggleMarket(k)}
                  >
                    {MARKET_LABELS[k]}
                  </button>
                  <button
                    className="cc-info"
                    aria-label={`About ${MARKET_LABELS[k]} regulation`}
                    aria-expanded={infoOpen === k}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (infoOpen === k) {
                        setInfoOpen(null);
                        return;
                      }
                      const rect = (
                        e.currentTarget.parentElement as HTMLElement
                      )?.getBoundingClientRect();
                      setInfoFlip(!!rect && rect.left + 320 > window.innerWidth - 16);
                      setInfoOpen(k);
                    }}
                  >
                    i
                  </button>
                  {infoOpen === k && (
                    <div
                      className="cc-infobox"
                      role="dialog"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="cc-infotitle">{MARKET_LABELS[k]}</div>
                      <div className="cc-inforow">
                        <span>Regulator</span>
                        <ul className="cc-bullets">
                          {MARKET_INFO[k].regulator.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="cc-inforow">
                        <span>Key laws</span>
                        <ul className="cc-bullets">
                          {MARKET_INFO[k].laws.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <button className="kf-tag cc-selectall" onClick={toggleSelectAll}>
                {allSelected ? "Clear all" : "Select all"}
              </button>
            </div>
            {selectedMarkets.length === 0 && (
              <div className="kf-fhint" style={{ color: "#9B2C43" }}>
                Select at least one market to run a check.
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <div style={{ flex: "1 1 220px" }}>
              <div className="kf-flabel">Product category</div>
              <select
                className="kf-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryKey)}
              >
                {(Object.entries(CATEGORY_LABELS) as [CategoryKey, string][]).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            {mode === "website" && (
              <div style={{ flex: "2 1 320px" }}>
                <div className="kf-flabel">
                  Product page URL{" "}
                  <span style={{ fontWeight: 400, textTransform: "none", color: "var(--faint)" }}>
                    (optional - fetched live)
                  </span>
                </div>
                <input
                  className="kf-input"
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://…"
                />
              </div>
            )}
          </div>

          {mode === "website" && (
            <label className="kf-check cc-sub">
              <input
                type="checkbox"
                checked={subscriptionFlag}
                onChange={(e) => setSubscriptionFlag(e.target.checked)}
              />
              This page includes a subscription / auto-renewal offer
            </label>
          )}

          {mode === "website" && (
            <div>
              <div className="kf-flabel">
                Page content{" "}
                <span style={{ fontWeight: 400, textTransform: "none", color: "var(--faint)" }}>
                  (paste the page text, or fetch it from the URL above)
                </span>
              </div>
              <textarea
                className="kf-bigarea"
                style={{ minHeight: 180 }}
                value={pageText}
                onChange={(e) => setPageText(e.target.value)}
                placeholder="Paste headlines, claims, pricing blocks, ingredient lists…"
              />
            </div>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 8 }}>
            <button className="kf-btn kf-btn-pine" onClick={handleRun} disabled={!canRun || loading}>
              {loading ? "Reviewing…" : mode === "ad" ? "Run check" : "Run audit"}
            </button>
            {loading && (
              <span className="kf-updated" style={{ color: "var(--soft)" }}>
                {statusLine || "Checking against the rulebook…"}
              </span>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="cc-note" style={{ marginTop: 22, background: "#FBF0F2", borderColor: "#E7C3CB" }}>
            <span className="lbl" style={{ color: "#9B2C43" }}>Error</span>
            <span style={{ color: "#9B2C43" }}>{error}</span>
          </div>
        )}

        {/* Skeleton cards for website audit mode */}
        {loading && mode === "website" && (
          <div style={{ marginTop: 30, display: "flex", flexDirection: "column", gap: 14 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} className="cc-finding" style={{ borderLeftColor: "var(--line-2)" }}>
                <div className="cc-skel" style={{ height: 16, width: "70%", marginBottom: 12 }} />
                <div className="cc-skel" style={{ height: 10, width: "40%", marginBottom: 10 }} />
                <div className="cc-skel" style={{ height: 10, width: "90%" }} />
              </div>
            ))}
          </div>
        )}

        {/* Results */}
        {result && (
          <div style={{ marginTop: 34 }}>
            <div className="cc-findhead">
              <h2 className="serif" style={{ fontSize: 21, fontWeight: 500, margin: 0 }}>
                Findings
              </h2>
              <div className="cc-actions">
                <button className="kf-btn kf-btn-ghost kf-btn-sm" onClick={copyReport}>
                  {copied ? "Copied ✓" : "Copy report"}
                </button>
                <button className="kf-btn kf-btn-ghost kf-btn-sm" onClick={handleSlack}>
                  {slackState === "sending"
                    ? "Sending…"
                    : slackState === "sent"
                      ? "Sent to Slack ✓"
                      : slackState === "error"
                        ? "Slack failed"
                        : "Send to Slack"}
                </button>
                <a
                  className="kf-btn kf-btn-ghost kf-btn-sm"
                  href={mailtoHref()}
                  style={{ textDecoration: "none" }}
                >
                  Email
                </a>
              </div>
            </div>

            <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--soft)", margin: "0 0 20px" }}>
              {result.overall}
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {result.findings.map((f, i) => (
                <FindingCard key={i} finding={f} />
              ))}
            </div>

            {result.missing_context && result.missing_context.length > 2 && (
              <div className="cc-note" style={{ marginTop: 18 }}>
                <span className="lbl">To sharpen</span>
                <span>{result.missing_context}</span>
              </div>
            )}

            <div className="cc-disclaimer">
              PRE-SCREEN ONLY. This tool catches common patterns; it is not legal advice and does
              not replace counsel review. Route borderline or high-stakes items to the compliance
              lead.
            </div>
          </div>
        )}

        {/* Raw fallback if JSON parsing failed */}
        {rawFallback && (
          <div style={{ marginTop: 34 }}>
            <h2 className="serif" style={{ fontSize: 21, fontWeight: 500, margin: "0 0 12px" }}>
              Review
            </h2>
            <div className="cc-finding" style={{ borderLeftColor: "var(--line-2)", whiteSpace: "pre-wrap", fontSize: 13.5, lineHeight: 1.6 }}>
              {rawFallback}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="cc-foot">
          Rulebase {rulebaseVersion} · Rules last verified {RULES_LAST_VERIFIED} ·
          compliance.evolutagency.com
        </div>
      </div>
    </>
  );
}
