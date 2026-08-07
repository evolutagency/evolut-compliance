import { VERDICTS, type Finding, type Verdict } from "../lib/types";

// Page-level = a finding about a MISSING element (no FDA disclaimer, no NPN, no
// reference-price basis…) rather than a specific quote. The model returns an
// empty/generic quote for those.
function isPageLevel(quote: string): boolean {
  const q = quote.trim().toLowerCase();
  if (q.length === 0) return true;
  return (
    q === "page-level" ||
    q === "n/a" ||
    q.startsWith("(no ") ||
    q.startsWith("missing") ||
    q.startsWith("no ")
  );
}

const verdictClass: Record<Verdict, string> = {
  PROHIBITED: "prohibited",
  HIGH_RISK: "high_risk",
  NEEDS_CONTEXT: "needs_context",
  OK: "ok",
};

export default function FindingCard({ finding }: { finding: Finding }) {
  const v = VERDICTS[finding.verdict] || VERDICTS.NEEDS_CONTEXT;
  const cls = verdictClass[finding.verdict] ?? "needs_context";
  const pageLevel = isPageLevel(finding.quote);

  return (
    <div className={`cc-finding b-${cls}`}>
      <div className="cc-fhead">
        {pageLevel ? (
          <span className="cc-pagelevel">
            Page-level{finding.quote.trim() && ` · ${finding.quote}`}
          </span>
        ) : (
          <div className="cc-fquote">&ldquo;{finding.quote}&rdquo;</div>
        )}
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {finding.verified === false && (
            <span
              className="cc-unverified"
              title={finding.verify_note || "Not verified — route to a human before relying on it."}
            >
              ⚠ Not verified
            </span>
          )}
          <span className={`cc-verdict v-${cls}`}>
            <span className="dot" />
            {v.label}
          </span>
        </div>
      </div>
      {finding.verified === false && finding.verify_note && (
        <div className="cc-unverified-note">{finding.verify_note}</div>
      )}

      {finding.legal_basis && <div className="cc-basis">{finding.legal_basis}</div>}
      <div className="cc-fexplain">{finding.explanation}</div>

      {finding.market_notes && finding.market_notes.length > 2 && (
        <div className="cc-note">
          <span className="lbl">Per market</span>
          <span>{finding.market_notes}</span>
        </div>
      )}

      {finding.fix && (
        <div className="cc-fix">
          <span className="lbl">Fix</span>
          {finding.fix}
        </div>
      )}
    </div>
  );
}
