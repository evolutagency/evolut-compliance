import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, isAllowedEmail } from "./lib/supabase";
import Login from "./components/Login";
import ClaimCheck from "./components/ClaimCheck";
import Admin from "./components/Admin";

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
    });
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  function navigate(to: string) {
    window.history.pushState({}, "", to);
    setPath(to);
  }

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
  if (path.startsWith("/admin")) return shell(<Admin email={email!} onNavigate={navigate} />);
  return shell(<ClaimCheck email={email!} onNavigate={navigate} />);
}
