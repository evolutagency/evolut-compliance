import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireUser, sendError } from "./_lib/auth.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  try {
    await requireUser(req);

    const webhook = process.env.SLACK_WEBHOOK_URL;
    if (!webhook) {
      res.status(503).json({ error: "Slack is not configured for this deployment." });
      return;
    }

    const text = (req.body?.text ?? "").toString();
    if (!text.trim()) {
      res.status(400).json({ error: "Nothing to send." });
      return;
    }

    const slackRes = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });

    if (!slackRes.ok) {
      res.status(502).json({ error: "Slack rejected the message." });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
}
