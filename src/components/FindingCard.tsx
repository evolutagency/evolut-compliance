import { VERDICTS, type Finding } from "../lib/types";
import { gold, rule } from "../styles";

// A finding is "page-level" when it flags a MISSING element (no FDA disclaimer,
// no reference-price basis, no NPN, etc.) rather than a specific quote — the
// model returns an empty or generic quote for those.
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

export default function FindingCard({ finding }: { finding: Finding }) {
  const v = VERDICTS[finding.verdict] || VERDICTS.NEEDS_CONTEXT;
  const pageLevel = isPageLevel(finding.quote);

  return (
    <div
      style={{
        background: "#FFFFFF",
        border: `1px solid ${rule}`,
        borderLeft: `4px solid ${v.color}`,
        borderRadius: 2,
        padding: "16px 18px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: "1 1 300px" }}>
          {pageLevel ? (
            <span
              className="cc-mono"
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                letterSpacing: ".08em",
                textTransform: "uppercase",
                color: gold,
                border: `1px solid ${rule}`,
                borderRadius: 2,
                padding: "2px 8px",
              }}
            >
              Page-level {finding.quote.trim() && `· ${finding.quote}`}
            </span>
          ) : (
            <div className="cc-serif" style={{ fontSize: 15, fontStyle: "italic", lineHeight: 1.4 }}>
              &ldquo;{finding.quote}&rdquo;
            </div>
          )}
        </div>
        <span className="cc-stamp" style={{ color: v.color, background: v.bg }}>
          {v.label}
        </span>
      </div>

      <div
        className="cc-mono"
        style={{
          fontSize: 11,
          letterSpacing: ".06em",
          color: gold,
          margin: "10px 0 6px",
          textTransform: "uppercase",
        }}
      >
        {finding.legal_basis}
      </div>
      <div style={{ fontSize: 13.5, lineHeight: 1.5, color: "#3B4356" }}>
        {finding.explanation}
      </div>

      {finding.market_notes && finding.market_notes.length > 2 && (
        <div
          style={{
            marginTop: 8,
            fontSize: 12.5,
            lineHeight: 1.5,
            color: "#17233B",
            background: "#F1EFE7",
            borderRadius: 2,
            padding: "8px 10px",
          }}
        >
          <span
            style={{
              fontWeight: 700,
              letterSpacing: ".05em",
              fontSize: 10.5,
              textTransform: "uppercase",
              color: gold,
            }}
          >
            Per market&nbsp;&nbsp;
          </span>
          {finding.market_notes}
        </div>
      )}

      {finding.fix && (
        <div
          style={{
            marginTop: 10,
            paddingTop: 10,
            borderTop: `1px dashed ${rule}`,
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <span
            style={{
              fontWeight: 700,
              letterSpacing: ".05em",
              fontSize: 11,
              textTransform: "uppercase",
              color: "#1E6B45",
            }}
          >
            Fix&nbsp;&nbsp;
          </span>
          {finding.fix}
        </div>
      )}
    </div>
  );
}
