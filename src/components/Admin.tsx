import { useEffect, useState } from "react";
import { fetchAdminStats, type AdminStats } from "../lib/api";
import { VERDICTS, type Verdict } from "../lib/types";
import Logo from "./Logo";

const verdictClass: Record<string, string> = {
  PROHIBITED: "prohibited",
  HIGH_RISK: "high_risk",
  NEEDS_CONTEXT: "needs_context",
  OK: "ok",
};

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
    <>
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
          <button className="kf-btn kf-btn-ghost kf-btn-sm" onClick={() => onNavigate("/")}>
            Back to ClaimCheck
          </button>
        </div>
      </div>

      <div className="kf-shell">
        <div style={{ paddingTop: 22 }}>
          <div className="kf-eyebrow">Admin · quarterly rule-review feed</div>
          <h1 className="kf-h1 serif">Usage &amp; flags</h1>
        </div>

        {loading && (
          <div className="kf-loading">
            <div className="kf-spin" />
            Loading…
          </div>
        )}

        {error && (
          <div className="cc-note" style={{ marginTop: 20, background: "#FBF0F2", borderColor: "#E7C3CB" }}>
            <span className="lbl" style={{ color: "#9B2C43" }}>Error</span>
            <span style={{ color: "#9B2C43" }}>{error}</span>
          </div>
        )}

        {stats && (
          <>
            {/* Counts by verdict */}
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "24px 0 8px" }}>
              {Object.entries(stats.countsByVerdict).map(([v, n]) => {
                const meta = VERDICTS[v as Verdict];
                const cls = verdictClass[v] ?? "needs_context";
                return (
                  <div key={v} className="kf-stat" style={{ minWidth: 130 }}>
                    <div className="n">{n}</div>
                    <div style={{ marginTop: 8 }}>
                      <span className={`cc-verdict v-${cls}`}>
                        <span className="dot" />
                        {meta?.label ?? v}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Most frequently flagged phrases */}
            <h2 className="serif" style={{ fontSize: 18, fontWeight: 500, margin: "26px 0 12px" }}>
              Most frequently flagged phrases
            </h2>
            {stats.topPhrases.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--soft)" }}>No flagged phrases yet.</p>
            ) : (
              <div className="kf-table" style={{ marginBottom: 30, padding: "6px 16px" }}>
                <table className="cc-admin-table">
                  <tbody>
                    {stats.topPhrases.map((p) => (
                      <tr key={p.phrase}>
                        <td>{p.phrase}</td>
                        <td style={{ textAlign: "right", color: "var(--pine)", fontWeight: 700, width: 60 }}>
                          {p.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Recent checks */}
            <h2 className="serif" style={{ fontSize: 18, fontWeight: 500, margin: "26px 0 12px" }}>
              Recent checks
            </h2>
            <div className="kf-table" style={{ padding: "6px 16px", overflowX: "auto" }}>
              <table className="cc-admin-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>User</th>
                    <th>Mode</th>
                    <th>Markets</th>
                    <th>Verdict</th>
                    <th>Input</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recent.map((r) => {
                    const meta = r.top_verdict ? VERDICTS[r.top_verdict as Verdict] : null;
                    const cls = r.top_verdict ? verdictClass[r.top_verdict] : null;
                    return (
                      <tr key={r.id}>
                        <td style={{ whiteSpace: "nowrap", color: "var(--faint)" }}>
                          {new Date(r.created_at).toLocaleString("en-GB")}
                        </td>
                        <td>{r.user_email}</td>
                        <td>{r.mode}</td>
                        <td>{(r.markets || []).join(", ")}</td>
                        <td>
                          {meta && cls ? (
                            <span className={`cc-verdict v-${cls}`}>
                              <span className="dot" />
                              {meta.label}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="cc-truncate">{r.input_text_or_url}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="cc-foot">Rulebase {stats.rulebase_version}</div>
          </>
        )}
      </div>
    </>
  );
}
