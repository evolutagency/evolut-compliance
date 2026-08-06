import { supabase } from "./supabase";
import type { CheckRequest, CheckResponse } from "./types";

// Every call carries the Supabase access token as a Bearer header; the server
// verifies it and enforces the @evolutagency.com domain + rate limit.
async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function readError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    return body?.error || `Request failed (${res.status}).`;
  } catch {
    return `Request failed (${res.status}).`;
  }
}

export async function runCheck(payload: CheckRequest): Promise<CheckResponse> {
  const res = await fetch("/api/check", {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export interface FetchPageResult {
  text: string;
  truncated: boolean;
  title: string;
  wordCount: number;
}

export async function fetchPage(url: string): Promise<FetchPageResult> {
  const res = await fetch("/api/fetch-page", {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ url }),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function sendToSlack(text: string): Promise<void> {
  const res = await fetch("/api/slack", {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(await readError(res));
}

export interface AdminStats {
  recent: {
    id: string;
    created_at: string;
    user_email: string;
    mode: string;
    top_verdict: string | null;
    markets: string[];
    category: string;
    input_text_or_url: string;
  }[];
  countsByVerdict: Record<string, number>;
  topPhrases: { phrase: string; count: number }[];
  rulebase_version: string;
}

export async function fetchAdminStats(): Promise<AdminStats> {
  const res = await fetch("/api/admin-stats", {
    method: "GET",
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}
