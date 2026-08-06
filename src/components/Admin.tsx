import { useEffect, useState } from "react";
import { fetchAdminStats, type AdminStats } from "../lib/api";
import { VERDICTS, type Verdict } from "../lib/types";
import { gold, ink, rule } from "../styles";

export default function Admin({
  email,
  onNavigate,
}: {
  email: string;
  onNavigate: (to: string) => void;
}) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAdminStats()
      .then(setStats)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "40px 20px 80px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 14,
          marginBottom: 10,
          fontSize: 12,
          color: "#5A6272",
        }}
      >
        <span className="cc-mono">{email}</span>
        <button className="cc-ghost" onClick={() => onNavigate("/")}>
          Back to ClaimCheck
        </button>
      </div>

      <div style={{ borderBottom: `3px double ${ink}`, paddingBottom: 18, marginBottom: 24 }}>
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
          Admin · quarterly rule-review feed
        </div>
        <h1 className="cc-serif" style={{ fontSize: 30, margin: 0, fontWeight: 600 }}>
          Usage &amp; flags
        </h1>
      </div>

      {loading && (
        <span className="cc-pulse cc-mono" style={{ fontSize: 12, color: "#8A8F9C" }}>
          Loading…
        </span>
      )}

      {error && (
        <div
          style={{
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

      {stats && (
        <>
          {/* Counts by verdict */}
          <h2 className="cc-serif" style={{ fontSize: 18, margin: "8px 0 12px" }}>
            Counts by top verdict
          </h2>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 32 }}>
            {Object.entries(stats.countsByVerdict).map(([v, n]) => {
              const meta = VERDICTS[v as Verdict];
              return (
                <div
                  key={v}
                  style={{
                    border: `1px solid ${rule}`,
                    borderLeft: `4px solid ${meta?.color ?? "#8A8F9C"}`,
                    borderRadius: 2,
                    padding: "10px 14px",
                    background: "#FFFFFF",
                    minWidth: 120,
                  }}
                >
                  <div style={{ fontSize: 22, fontWeight: 700 }}>{n}</div>
                  <div className="cc-mono" style={{ fontSize: 11, color: "#5A6272" }}>
                    {meta?.label ?? v}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Most frequently flagged phrases */}
          <h2 className="cc-serif" style={{ fontSize: 18, margin: "8px 0 12px" }}>
            Most frequently flagged phrases
          </h2>
          {stats.topPhrases.length === 0 ? (
            <p style={{ fontSize: 13, color: "#5A6272" }}>No flagged phrases yet.</p>
          ) : (
            <div style={{ marginBottom: 32, overflowX: "auto" }}>
              <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
                <tbody>
                  {stats.topPhrases.map((p) => (
                    <tr key={p.phrase} style={{ borderBottom: `1px solid ${rule}` }}>
                      <td style={{ padding: "8px 10px" }}>{p.phrase}</td>
                      <td
                        className="cc-mono"
                        style={{ padding: "8px 10px", textAlign: "right", color: gold, width: 60 }}
                      >
                        {p.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Recent checks */}
          <h2 className="cc-serif" style={{ fontSize: 18, margin: "8px 0 12px" }}>
            Recent checks
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#5A6272" }}>
                  <th style={{ padding: "6px 8px" }}>When</th>
                  <th style={{ padding: "6px 8px" }}>User</th>
                  <th style={{ padding: "6px 8px" }}>Mode</th>
                  <th style={{ padding: "6px 8px" }}>Markets</th>
                  <th style={{ padding: "6px 8px" }}>Verdict</th>
                  <th style={{ padding: "6px 8px" }}>Input</th>
                </tr>
              </thead>
              <tbody>
                {stats.recent.map((r) => {
                  const meta = r.top_verdict ? VERDICTS[r.top_verdict as Verdict] : null;
                  return (
                    <tr key={r.id} style={{ borderBottom: `1px solid ${rule}` }}>
                      <td className="cc-mono" style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>
                        {new Date(r.created_at).toLocaleString("en-GB")}
                      </td>
                      <td style={{ padding: "6px 8px" }}>{r.user_email}</td>
                      <td style={{ padding: "6px 8px" }}>{r.mode}</td>
                      <td style={{ padding: "6px 8px" }}>{(r.markets || []).join(", ")}</td>
                      <td style={{ padding: "6px 8px", color: meta?.color ?? "#8A8F9C" }}>
                        {meta?.label ?? r.top_verdict ?? "-"}
                      </td>
                      <td
                        style={{
                          padding: "6px 8px",
                          maxWidth: 280,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {r.input_text_or_url}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div
            className="cc-mono"
            style={{ marginTop: 32, fontSize: 10, color: "#8A8F9C", letterSpacing: ".06em" }}
          >
            Rulebase {stats.rulebase_version}
          </div>
        </>
      )}
    </div>
  );
}
