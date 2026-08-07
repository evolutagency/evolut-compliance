import { useState } from "react";
import { supabase, isAllowedEmail } from "../lib/supabase";
import Logo from "./Logo";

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
    <div className="kf-gate">
      <Logo />
      <div className="kf-eyebrow" style={{ marginBottom: 6 }}>
        Internal pre-screen · EU consumer law
      </div>
      <h1 className="serif">Compliance check</h1>
      <p>Evolut Agency internal tool. Sign in with your agency email to continue.</p>

      {sent ? (
        <div className="ok">
          A magic sign-in link is on its way to <strong>{email}</strong>. Open it on this device
          to continue.
        </div>
      ) : (
        <form onSubmit={submit}>
          <input
            className="kf-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@evolutagency.com"
            autoFocus
          />
          {error && <div className="err">{error}</div>}
          <button className="kf-btn kf-btn-pine" type="submit" disabled={busy || !email.trim()}>
            {busy ? "Sending…" : "Send magic link"}
          </button>
        </form>
      )}

      <div className="muted">Access restricted to @evolutagency.com accounts.</div>
    </div>
  );
}
