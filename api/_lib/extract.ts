// Server-side page fetch + readable-text extraction. Dependency-free: fetches the
// URL (avoiding browser CORS), strips scripts/styles/markup, decodes common
// entities, caps at ~15k words, and detects JS-rendered shells so the UI can
// suggest paste mode.

const WORD_CAP = 15000;
const FETCH_TIMEOUT_MS = 15000;
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 ClaimCheck/2.0";

export class FetchPageError extends Error {
  status: number;
  suggestPaste: boolean;
  constructor(message: string, status = 422, suggestPaste = true) {
    super(message);
    this.status = status;
    this.suggestPaste = suggestPaste;
  }
}

export interface ExtractResult {
  text: string;
  title: string;
  truncated: boolean;
  wordCount: number;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&pound;": "£",
  "&euro;": "€",
  "&copy;": "©",
  "&reg;": "®",
  "&trade;": "™",
  "&hellip;": "…",
  "&mdash;": "-",
  "&ndash;": "-",
};

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&[a-zA-Z]+;/g, (m) => ENTITIES[m] ?? m);
}

export function htmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1]).trim() : "";

  let body = html;
  // Drop non-content elements entirely.
  body = body.replace(
    /<(script|style|noscript|svg|template|iframe|head)[\s\S]*?<\/\1>/gi,
    " ",
  );
  // Preserve block boundaries as newlines so prices, headings and disclaimers
  // don't run together.
  body = body.replace(
    /<\/?(p|div|section|article|header|footer|main|li|ul|ol|h[1-6]|br|tr|table|blockquote|figure|figcaption)[^>]*>/gi,
    "\n",
  );
  // Strip all remaining tags.
  body = body.replace(/<[^>]+>/g, " ");
  body = decodeEntities(body);
  // Collapse whitespace but keep line structure.
  body = body
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { title, text: body };
}

export function looksJsRendered(html: string, extractedWords: number): boolean {
  if (extractedWords >= 60) return false;
  // Common SPA shells / hydration roots with little server-rendered text.
  return /id=["'](root|__next|app|__nuxt|svelte)["']/i.test(html) || extractedWords < 20;
}

export async function fetchAndExtract(rawUrl: string): Promise<ExtractResult> {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new FetchPageError("That doesn't look like a valid URL.", 400, false);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchPageError("Only http(s) URLs are supported.", 400, false);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { "User-Agent": UA, Accept: "text/html,*/*" },
      redirect: "follow",
      signal: controller.signal,
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    throw new FetchPageError(
      aborted
        ? "The page took too long to respond. Try paste mode."
        : "Could not reach that page (it may block automated requests). Try paste mode.",
    );
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new FetchPageError(
      `The page returned ${res.status}. It may be behind bot protection — try paste mode.`,
    );
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("html") && !contentType.includes("text")) {
    throw new FetchPageError(
      "That URL isn't an HTML page. Paste the copy directly instead.",
    );
  }

  const html = await res.text();
  const { title, text } = htmlToText(html);
  const words = text ? text.split(/\s+/).filter(Boolean) : [];

  if (looksJsRendered(html, words.length)) {
    throw new FetchPageError(
      "This page renders its content with JavaScript, so there's little readable text to audit. Switch to paste mode and paste the page copy.",
    );
  }

  const truncated = words.length > WORD_CAP;
  const finalWords = truncated ? words.slice(0, WORD_CAP) : words;
  // Re-join on single spaces loses paragraph breaks; instead re-slice the text at
  // a word boundary near the cap to keep some structure.
  const finalText = truncated ? finalWords.join(" ") : text;

  return {
    text: finalText,
    title,
    truncated,
    wordCount: finalWords.length,
  };
}
