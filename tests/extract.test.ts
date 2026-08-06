import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, looksJsRendered } from "../api/_lib/extract.ts";

// Acceptance test 9 (extraction layer): a JS-heavy page yields little readable
// text and is detected so the UI can suggest paste mode.

test("extracts title, headings, prices and disclaimers from server-rendered HTML", () => {
  const html = `
    <html><head><title>Glow Serum</title></head>
    <body>
      <script>window.x = 1;</script>
      <h1>Doctor recommended glow serum</h1>
      <p>Was £59, now £39</p>
      <footer>This statement has not been evaluated.</footer>
    </body></html>`;
  const { title, text } = htmlToText(html);
  assert.equal(title, "Glow Serum");
  assert.match(text, /Doctor recommended glow serum/);
  assert.match(text, /Was £59, now £39/);
  assert.match(text, /not been evaluated/);
  assert.doesNotMatch(text, /window\.x/, "script contents stripped");
});

test("detects a JS-rendered SPA shell", () => {
  const spa = `<html><body><div id="root"></div><script src="/app.js"></script></body></html>`;
  const { text } = htmlToText(spa);
  const words = text.split(/\s+/).filter(Boolean).length;
  assert.equal(looksJsRendered(spa, words), true);
});

test("does not flag a content-rich page as JS-rendered", () => {
  const words = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ");
  const html = `<html><body><p>${words}</p></body></html>`;
  const { text } = htmlToText(html);
  const count = text.split(/\s+/).filter(Boolean).length;
  assert.equal(looksJsRendered(html, count), false);
});

test("decodes HTML entities including currency symbols", () => {
  const { text } = htmlToText(`<p>Save &pound;10 &amp; get 2&#43;1 free &euro;</p>`);
  assert.match(text, /Save £10 & get 2\+1 free €/);
});
