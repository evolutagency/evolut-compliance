import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  // Surfaced in the console during local setup; the login screen also shows a hint.
  console.warn(
    "Supabase env vars missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
  );
}

// Restricted to @evolutagency.com — the allowed-domain check is enforced both in
// the Supabase Auth settings (email domain allow-list) and server-side on every
// /api call. This client is only used for magic-link auth in the browser.
export const supabase = createClient(url ?? "", anonKey ?? "", {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const ALLOWED_EMAIL_DOMAIN = "evolutagency.com";

export function isAllowedEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  return email.toLowerCase().trim().endsWith("@" + ALLOWED_EMAIL_DOMAIN);
}
