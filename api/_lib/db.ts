import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CheckResult, MarketKey } from "./contract.js";

let admin: SupabaseClient | null = null;

// Service-role client — full DB access, server-only. Never ship this key to the
// browser.
export function getAdmin(): SupabaseClient {
  if (!admin) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key)
      throw new Error(
        "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.",
      );
    admin = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return admin;
}

export const RATE_LIMIT_PER_HOUR = 30;

// Count this user's checks in the last hour. Used to enforce 30/hour/user.
export async function countRecentChecks(userEmail: string): Promise<number> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await getAdmin()
    .from("checks")
    .select("id", { count: "exact", head: true })
    .eq("user_email", userEmail)
    .gte("created_at", since);
  if (error) throw new Error(`Rate-limit lookup failed: ${error.message}`);
  return count ?? 0;
}

export interface LogArgs {
  userEmail: string;
  mode: string;
  inputTextOrUrl: string;
  markets: MarketKey[];
  category: string;
  subscriptionFlag: boolean;
  topVerdict: string | null;
  responseJson: CheckResult | { raw: string };
  model: string;
  rulebaseVersion: string;
}

// Logs every request server-side. Failures here must not break the user's check,
// so callers should catch and continue.
export async function logCheck(args: LogArgs): Promise<void> {
  const { error } = await getAdmin().from("checks").insert({
    user_email: args.userEmail,
    mode: args.mode,
    input_text_or_url: args.inputTextOrUrl.slice(0, 8000),
    markets: args.markets,
    category: args.category,
    subscription_flag: args.subscriptionFlag,
    top_verdict: args.topVerdict,
    response_json: args.responseJson,
    model: args.model,
    rulebase_version: args.rulebaseVersion,
  });
  if (error) throw new Error(`Log insert failed: ${error.message}`);
}
