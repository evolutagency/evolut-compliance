import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireUser, sendError, AuthError } from "./_lib/auth.js";
import { countRecentChecks, logCheck, RATE_LIMIT_PER_HOUR } from "./_lib/db.js";
import { runCheck, MODEL } from "./_lib/anthropic.js";
import { rulebaseVersion } from "./_lib/rules.js";
import { topVerdict } from "./_lib/contract.js";
import {
  MARKET_KEYS,
  CATEGORY_LABELS,
  type CategoryKey,
  type MarketKey,
  type Mode,
} from "./_lib/contract.js";

interface Body {
  mode?: Mode;
  phrase?: string;
  pageText?: string;
  url?: string;
  category?: CategoryKey;
  markets?: MarketKey[];
  subscriptionFlag?: boolean;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  try {
    const user = await requireUser(req);

    const body = (req.body ?? {}) as Body;
    const mode: Mode = body.mode === "page" ? "page" : "phrase";
    const markets = (body.markets ?? []).filter((m): m is MarketKey =>
      MARKET_KEYS.includes(m),
    );
    const category: CategoryKey =
      body.category && body.category in CATEGORY_LABELS
        ? body.category
        : "food_supplement";
    const subscriptionFlag = Boolean(body.subscriptionFlag);
    const phrase = (body.phrase ?? "").trim();
    const pageText = (body.pageText ?? "").trim();
    const url = (body.url ?? "").trim();

    if (markets.length === 0)
      throw new AuthError("Select at least one target market.", 400);

    if (mode === "phrase" && !phrase)
      throw new AuthError("Enter a copy fragment to check.", 400);
    if (mode === "page" && !pageText && !url)
      throw new AuthError("Provide page content or a URL to audit.", 400);

    // Rate limit: 30 checks/hour/user.
    const recent = await countRecentChecks(user.email);
    if (recent >= RATE_LIMIT_PER_HOUR) {
      res.status(429).json({
        error: `Rate limit reached (${RATE_LIMIT_PER_HOUR} checks/hour). Try again shortly.`,
      });
      return;
    }

    const outcome = await runCheck({
      mode,
      phrase,
      pageText,
      url,
      category,
      markets,
      subscriptionFlag,
    });

    const version = rulebaseVersion();

    // Log every request server-side; never let a logging failure break the check.
    try {
      await logCheck({
        userEmail: user.email,
        mode,
        inputTextOrUrl: mode === "page" ? url || pageText : phrase,
        markets,
        category,
        subscriptionFlag,
        topVerdict: outcome.result ? topVerdict(outcome.result) : null,
        responseJson: outcome.result ?? { raw: outcome.raw ?? "" },
        model: MODEL,
        rulebaseVersion: version,
      });
    } catch (logErr) {
      console.error("logCheck failed:", logErr);
    }

    res.status(200).json({
      result: outcome.result,
      raw: outcome.raw,
      rulebase_version: version,
    });
  } catch (err) {
    sendError(res, err);
  }
}
