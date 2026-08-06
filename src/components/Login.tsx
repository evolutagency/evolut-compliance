import { useState } from "react";
import { supabase, isAllowedEmail } from "../lib/supabase";
import { gold, ink, rule, labelStyle } from "../styles";

export default function Login() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!isAllowedEmail(email)) {
      setError("Use your @evolutagency.com email address.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (err) setError(err.message);
    else setSent(true);
  }

  return (
    <div style={{ maxWidth: 440, margin: "0 auto", padding: "80px 20px" }}>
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
          Internal pre-screen · EU consumer law
        </div>
        <h1 className="cc-serif" style={{ fontSize: 34, margin: 0, fontWeight: 600 }}>
          ClaimCheck
        </h1>
        <p style={{ margin: "8px 0 0", fontSize: 14, color: "#5A6272", lineHeight: 1.5 }}>
          Evolut Agency internal tool. Sign in with your agency email to continue.
        </p>
      </div>

      {sent ? (
        <div
          style={{
            border: `1px solid ${rule}`,
            background: "#FFFFFF",
            borderRadius: 2,
            padding: "16px 18px",
            fontSize: 14,
            lineHeight: 1.55,
          }}
        >
          A magic sign-in link is on its way to <strong>{email}</strong>. Open it on this
          device to continue.
        </div>
      ) : (
        <form onSubmit={submit}>
          <label style={labelStyle}>Work email</label>
          <input
            className="cc-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@evolutagency.com"
            autoFocus
          />
          {error && (
            <div style={{ fontSize: 12, color: "#B3261E", marginTop: 8 }}>{error}</div>
          )}
          <button
            className="cc-run"
            type="submit"
            disabled={busy || !email.trim()}
            style={{ marginTop: 16 }}
          >
            {busy ? "Sending…" : "Send magic link"}
          </button>
        </form>
      )}

      <div
        className="cc-mono"
        style={{ marginTop: 28, fontSize: 10.5, color: "#8A8F9C", letterSpacing: ".05em" }}
      >
        Access restricted to @evolutagency.com accounts.
      </div>
    </div>
  );
}
