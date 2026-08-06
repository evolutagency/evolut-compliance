import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { runCheck, fetchPage, sendToSlack } from "../lib/api";
import { buildReportText } from "../lib/report";
import {
  CATEGORY_LABELS,
  MARKET_LABELS,
  MARKET_ORDER,
  type CategoryKey,
  type CheckResult,
  type MarketKey,
  type Mode,
} from "../lib/types";
import { gold, ink, paper, rule, labelStyle } from "../styles";
import FindingCard from "./FindingCard";

const LS_MARKETS = "cc_markets";
const LS_CATEGORY = "cc_category";
const RULES_LAST_VERIFIED = "August 2026";

function loadMarkets(): Record<MarketKey, boolean> {
  const base = Object.fromEntries(
    MARKET_ORDER.map((k) => [k, k === "EU"]),
  ) as Record<MarketKey, boolean>;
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

export default function ClaimCheck({
  email,
  onNavigate,
}: {
  email: string;
  onNavigate: (to: string) => void;
}) {
  const [mode, setMode] = useState<Mode>("phrase");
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
    (mode === "phrase"
      ? phrase.trim().length > 0
      : pageText.trim().length > 0 || url.trim().length > 0);

  function toggleMarket(k: MarketKey) {
    setMarkets((m) => ({ ...m, [k]: !m[k] }));
  }
  function toggleSelectAll() {
    const next = !allSelected;
    setMarkets(
      Object.fromEntries(MARKET_ORDER.map((k) => [k, next])) as Record<
        MarketKey,
        boolean
      >,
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

      // Audit flow: fetch the page server-side first, then pass the extracted
      // text to /api/check.
      if (mode === "page" && url.trim() && !effectivePageText) {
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
        phrase: phrase.trim() || undefined,
        pageText: mode === "page" ? effectivePageText || undefined : undefined,
        url: url.trim() || undefined,
        category,
        markets: selectedMarkets,
        subscriptionFlag,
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
    const subject = `ClaimCheck pre-screen — ${selectedMarkets.join(", ")}`;
    return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
      report(),
    )}`;
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "40px 20px 80px" }}>
      {/* Top bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 14,
          marginBottom: 10,
          fontSize: 12,
          color: "#5A6272",
        }}
      >
        <span className="cc-mono">{email}</span>
        <button className="cc-ghost" onClick={() => onNavigate("/admin")}>
          Admin
        </button>
        <button className="cc-ghost" onClick={signOut}>
          Sign out
        </button>
      </div>

      {/* Header */}
      <div style={{ borderBottom: `3px double ${ink}`, paddingBottom: 18, marginBottom: 6 }}>
        <div
          className="cc-mono"
          style={{
            fontSize: 11,
            letterSpacing: ".18em",
            color: gold,
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          Internal pre-screen · EU consumer law
        </div>
        <h1 className="cc-serif" style={{ fontSize: 34, margin: 0, fontWeight: 600, letterSpacing: "-.01em" }}>
          ClaimCheck
        </h1>
        <p style={{ margin: "8px 0 0", fontSize: 14, color: "#5A6272", maxWidth: 560, lineHeight: 1.5 }}>
          Paste a copy fragment or a whole page. Get verdicts mapped to the regulation, in plain
          language. Pre-screening only - not legal sign-off.
        </p>
      </div>
      <div
        className="cc-mono"
        style={{ fontSize: 10, color: "#8A8F9C", letterSpacing: ".08em", marginBottom: 28 }}
      >
        EU: 1924/2006 · UCPD · Omnibus &nbsp;|&nbsp; SE: MFL &nbsp;|&nbsp; NO: kosttilskuddforskriften
        &nbsp;|&nbsp; CH: PBV · UWG &nbsp;|&nbsp; UK: GB Register · DMCC &nbsp;|&nbsp; US: DSHEA · FTC
        §5 · ROSCA &nbsp;|&nbsp; CA: NPN · Competition Act
      </div>

      {/* Mode tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 24 }}>
        <button
          className={`cc-tab ${mode === "phrase" ? "active" : ""}`}
          onClick={() => setMode("phrase")}
        >
          Check a phrase
        </button>
        <button
          className={`cc-tab ${mode === "page" ? "active" : ""}`}
          onClick={() => setMode("page")}
        >
          Audit a full page
        </button>
      </div>

      {/* Inputs */}
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        {mode === "phrase" && (
          <div>
            <label style={labelStyle}>Copy fragment</label>
            <textarea
              className="cc-input"
              rows={3}
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder={`e.g. "The Surgeon's Secret Bundle" or "2+1 FREE - save €59"`}
            />
          </div>
        )}

        <div>
          <label style={labelStyle}>
            Target markets{" "}
            <span style={{ fontWeight: 400, textTransform: "none", color: "#8A8F9C" }}>
              (select all that apply - divergences are flagged per market)
            </span>
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {MARKET_ORDER.map((k) => (
              <button
                key={k}
                onClick={() => toggleMarket(k)}
                aria-pressed={markets[k]}
                className="cc-tab"
                style={markets[k] ? { background: ink, color: paper, borderColor: ink } : {}}
              >
                {markets[k] ? "✓ " : ""}
                {MARKET_LABELS[k]}
              </button>
            ))}
            <button
              onClick={toggleSelectAll}
              className="cc-tab"
              style={{ fontStyle: "italic", color: gold, borderColor: gold }}
            >
              {allSelected ? "Clear all" : "Select all"}
            </button>
          </div>
          {selectedMarkets.length === 0 && (
            <div style={{ fontSize: 12, color: "#B3261E", marginTop: 6 }}>
              Select at least one market to run a check.
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 220px" }}>
            <label style={labelStyle}>Product category</label>
            <select
              className="cc-input"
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
          <div style={{ flex: "2 1 320px" }}>
            <label style={labelStyle}>
              Product page URL{" "}
              <span style={{ fontWeight: 400, textTransform: "none", color: "#8A8F9C" }}>
                (optional - fetched live)
              </span>
            </label>
            <input
              className="cc-input"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
            />
          </div>
        </div>

        {/* Subscription toggle */}
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 13,
            color: "#3B4356",
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={subscriptionFlag}
            onChange={(e) => setSubscriptionFlag(e.target.checked)}
          />
          This page includes a subscription / auto-renewal offer
        </label>

        <div>
          <label style={labelStyle}>
            {mode === "page" ? "Page content" : "Page content for context"}{" "}
            <span style={{ fontWeight: 400, textTransform: "none", color: "#8A8F9C" }}>
              (optional - paste the PDP or landing page text)
            </span>
          </label>
          <textarea
            className="cc-input"
            rows={mode === "page" ? 8 : 4}
            value={pageText}
            onChange={(e) => setPageText(e.target.value)}
            placeholder="Paste headlines, claims, pricing blocks, ingredient lists…"
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <button className="cc-run" onClick={handleRun} disabled={!canRun || loading}>
            {loading ? "Reviewing…" : mode === "phrase" ? "Run check" : "Run audit"}
          </button>
          {loading && (
            <span className="cc-pulse" style={{ fontSize: 13, color: "#5A6272" }}>
              {statusLine || "Checking against the rulebook…"}
            </span>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            marginTop: 24,
            border: `1px solid #B3261E`,
            background: "#FBEDEB",
            borderRadius: 2,
            padding: "12px 16px",
            fontSize: 13,
            color: "#7A1A15",
          }}
        >
          {error}
        </div>
      )}

      {/* Skeleton cards for audit mode while loading */}
      {loading && mode === "page" && (
        <div style={{ marginTop: 36, display: "flex", flexDirection: "column", gap: 14 }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                background: "#FFFFFF",
                border: `1px solid ${rule}`,
                borderRadius: 2,
                padding: "16px 18px",
              }}
            >
              <div className="cc-skeleton" style={{ height: 16, width: "70%", marginBottom: 12 }} />
              <div className="cc-skeleton" style={{ height: 10, width: "40%", marginBottom: 10 }} />
              <div className="cc-skeleton" style={{ height: 10, width: "90%" }} />
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {result && (
        <div style={{ marginTop: 36 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              borderBottom: `1px solid ${rule}`,
              paddingBottom: 10,
              marginBottom: 4,
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <h2 className="cc-serif" style={{ fontSize: 20, margin: 0, fontWeight: 600 }}>
              Findings
            </h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="cc-ghost" onClick={copyReport}>
                {copied ? "Copied ✓" : "Copy report"}
              </button>
              <button className="cc-ghost" onClick={handleSlack}>
                {slackState === "sending"
                  ? "Sending…"
                  : slackState === "sent"
                    ? "Sent to Slack ✓"
                    : slackState === "error"
                      ? "Slack failed"
                      : "Send to Slack"}
              </button>
              <a className="cc-ghost" href={mailtoHref()} style={{ textDecoration: "none" }}>
                Email
              </a>
            </div>
          </div>
          <p style={{ fontSize: 14, lineHeight: 1.55, color: "#3B4356", margin: "12px 0 20px" }}>
            {result.overall}
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {result.findings.map((f, i) => (
              <FindingCard key={i} finding={f} />
            ))}
          </div>

          {result.missing_context && result.missing_context.length > 2 && (
            <div
              style={{
                marginTop: 18,
                fontSize: 13,
                color: "#5A6272",
                borderTop: `1px solid ${rule}`,
                paddingTop: 12,
              }}
            >
              <strong>To sharpen the verdict:</strong> {result.missing_context}
            </div>
          )}

          <div
            className="cc-mono"
            style={{
              marginTop: 28,
              fontSize: 10.5,
              color: "#8A8F9C",
              letterSpacing: ".05em",
              lineHeight: 1.6,
            }}
          >
            PRE-SCREEN ONLY. This tool catches common patterns; it is not legal advice and does not
            replace counsel review. Route borderline or high-stakes items to the compliance lead.
          </div>
        </div>
      )}

      {/* Raw fallback if JSON parsing failed */}
      {rawFallback && (
        <div style={{ marginTop: 36 }}>
          <h2 className="cc-serif" style={{ fontSize: 20, margin: "0 0 12px", fontWeight: 600 }}>
            Review
          </h2>
          <div
            style={{
              background: "#FFFFFF",
              border: `1px solid ${rule}`,
              borderRadius: 2,
              padding: "16px 18px",
              fontSize: 13.5,
              lineHeight: 1.6,
              whiteSpace: "pre-wrap",
            }}
          >
            {rawFallback}
          </div>
        </div>
      )}

      {/* Footer: rulebase version + last verified */}
      <div
        className="cc-mono"
        style={{
          marginTop: 48,
          paddingTop: 16,
          borderTop: `1px solid ${rule}`,
          fontSize: 10,
          color: "#8A8F9C",
          letterSpacing: ".06em",
        }}
      >
        Rulebase {rulebaseVersion} · Rules last verified {RULES_LAST_VERIFIED} ·
        compliance.evolutagency.com
      </div>
    </div>
  );
}
