import {
  CATEGORY_LABELS,
  MARKET_LABELS,
  VERDICTS,
  type CategoryKey,
  type CheckResult,
  type MarketKey,
} from "./types";

// The single report text format, reused by Copy report, Send to Slack, and the
// mailto export. Ported verbatim from the prototype's copyReport().
export function buildReportText(opts: {
  result: CheckResult;
  category: CategoryKey;
  markets: MarketKey[];
  url?: string;
  date?: string;
}): string {
  const { result, category, markets, url } = opts;
  const date = opts.date ?? new Date().toLocaleDateString("en-GB");

  const lines: (string | null)[] = [
    `EU compliance pre-screen — ${date}`,
    `Category: ${CATEGORY_LABELS[category]}`,
    `Markets: ${markets.map((k) => MARKET_LABELS[k]).join(", ")}`,
    url && url.trim() ? `Page: ${url.trim()}` : null,
    ``,
    `Summary: ${result.overall}`,
    ``,
    ...result.findings.map(
      (f, i) =>
        `${i + 1}. "${f.quote}" — ${VERDICTS[f.verdict]?.label || f.verdict}` +
        (f.verified === false ? " [NOT VERIFIED]" : "") +
        `\n   Basis: ${f.legal_basis}\n` +
        `   Why: ${f.explanation}` +
        (f.verified === false && f.verify_note ? `\n   Not verified: ${f.verify_note}` : "") +
        (f.market_notes && f.market_notes.length > 2
          ? `\n   Per market: ${f.market_notes}`
          : "") +
        `\n   Fix: ${f.fix}`,
    ),
    result.missing_context
      ? `\nTo sharpen the verdict: ${result.missing_context}`
      : null,
    ``,
    `Pre-screening only — not legal sign-off. Route borderline items to compliance.`,
  ];

  return lines.filter((l): l is string => l !== null).join("\n");
}
