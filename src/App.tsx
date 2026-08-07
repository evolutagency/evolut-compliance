import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, isAllowedEmail } from "./lib/supabase";
import Login from "./components/Login";
import ClaimCheck from "./components/ClaimCheck";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const shell = (children: React.ReactNode) => <div className="kf">{children}</div>;

  if (loading) {
    return shell(
      <div className="kf-loading">
        <div className="kf-spin" />
        Loading…
      </div>,
    );
  }

  const email = session?.user.email;
  const signedIn = Boolean(session && isAllowedEmail(email));

  if (!signedIn) return shell(<Login />);
  return shell(<ClaimCheck email={email!} />);
}
