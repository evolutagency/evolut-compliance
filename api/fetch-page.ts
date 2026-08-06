import type { VercelRequest, VercelResponse } from "@vercel/node";
import { requireUser, sendError } from "./_lib/auth.js";
import { fetchAndExtract, FetchPageError } from "./_lib/extract.js";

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
    const url = (req.body?.url ?? "").toString();
    if (!url.trim()) {
      res.status(400).json({ error: "No URL provided." });
      return;
    }

    const result = await fetchAndExtract(url);
    res.status(200).json(result);
  } catch (err) {
    if (err instanceof FetchPageError) {
      res.status(err.status).json({
        error: err.message,
        suggestPaste: err.suggestPaste,
      });
      return;
    }
    sendError(res, err);
  }
}
