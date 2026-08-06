import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireUser, requireAdmin, sendError } from "./_lib/auth.js";
import { getAdmin } from "./_lib/db.js";
import { rulebaseVersion } from "./_lib/rules.js";
import type { CheckResult } from "./_lib/contract.js";

const RECENT_LIMIT = 500;

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  try {
    const user = await requireUser(req);
    requireAdmin(user);

    const { data, error } = await getAdmin()
      .from("checks")
      .select(
        "id, created_at, user_email, mode, top_verdict, markets, category, input_text_or_url, response_json",
      )
      .order("created_at", { ascending: false })
      .limit(RECENT_LIMIT);

    if (error) throw new Error(error.message);
    const rows = data ?? [];

    const countsByVerdict: Record<string, number> = {};
    const phraseCounts = new Map<string, number>();

    for (const row of rows) {
      const v = row.top_verdict || "NONE";
      countsByVerdict[v] = (countsByVerdict[v] ?? 0) + 1;

      const rj = row.response_json as CheckResult | { raw: string } | null;
      if (rj && "findings" in rj && Array.isArray(rj.findings)) {
        for (const f of rj.findings) {
          if (f.verdict === "PROHIBITED" || f.verdict === "HIGH_RISK") {
            const key = (f.quote || "").trim().toLowerCase();
            if (key) phraseCounts.set(key, (phraseCounts.get(key) ?? 0) + 1);
          }
        }
      }
    }

    const topPhrases = [...phraseCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25)
      .map(([phrase, count]) => ({ phrase, count }));

    // Trim the recent list to the fields the admin table renders.
    const recent = rows.slice(0, 100).map((r) => ({
      id: r.id,
      created_at: r.created_at,
      user_email: r.user_email,
      mode: r.mode,
      top_verdict: r.top_verdict,
      markets: r.markets,
      category: r.category,
      input_text_or_url: r.input_text_or_url,
    }));

    res.status(200).json({
      recent,
      countsByVerdict,
      topPhrases,
      rulebase_version: rulebaseVersion(),
    });
  } catch (err) {
    sendError(res, err);
  }
}
