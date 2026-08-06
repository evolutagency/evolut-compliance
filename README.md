# ClaimCheck — Evolut internal compliance pre-screen

Internal web app for **compliance.evolutagency.com**. Copywriters and content leads
paste marketing copy (a phrase or a whole page) for supplement / beauty / wellness
brands and get compliance verdicts mapped to the regulation across 7 markets
(EU, Sweden, Norway, Switzerland, UK, USA, Canada) **before** it ships.

It is a **pre-screen, not legal sign-off.** Every result carries that disclaimer.

Built from the `claimcheck_evolut.jsx` prototype (kept in the repo root as the
source of truth for the rulebook, the JSON output contract, and the visual design).

---

## How it works

```
Browser (React/Vite SPA)                Vercel serverless (/api)          External
─────────────────────────               ────────────────────────         ─────────
Login (Supabase magic link) ─ token ─▶  requireUser()  ── verify ──▶ Supabase Auth
ClaimCheck / Admin UI                   /api/check   ── model ────▶ Anthropic (server-only key)
                                        /api/fetch-page (server fetch, no CORS)
                                        /api/slack   ── webhook ──▶ Slack
                                        every check  ── insert ──▶ Supabase Postgres (checks)
```

- **The browser never talks to Anthropic.** The API key lives only in a server env
  var; all model calls are server-side.
- Auth is a Supabase magic link restricted to `@evolutagency.com`. The domain is
  enforced **both** in the browser and on **every** `/api` call.

### Repo structure

```
/src            frontend (React + Vite + TypeScript)
  /lib          supabase client, api helpers, types (output contract), report text
  /components   Login, ClaimCheck, FindingCard, Admin
/api            Vercel serverless functions
  /_lib         rules assembler, anthropic runner, contract+tolerantParse, auth, db, extract
  check.ts, fetch-page.ts, slack.ts, admin-stats.ts
/rules          the rulebase as editable markdown (_core.md + one per market)
/supabase       SQL migrations
/tests          unit tests (parse, extract) + live acceptance harness
claimcheck_evolut.jsx   original prototype (reference)
```

---

## The rulebase (`/rules`)

The full expert-verified rulebook was extracted **verbatim** from the prototype
into markdown so non-developers can edit it without touching TypeScript:

- `_core.md` — role, EU baseline (sections 1–7), verdict levels, output format.
- `se.md · no.md · ch.md · uk.md · us.md · ca.md` — per-market overlays.

Each file has frontmatter (`market`, `last_verified`, `sources_checked`). At request
time the backend concatenates `_core.md` + the selected market overlays + the hard
system instructions into the system prompt (`api/_lib/rules.ts`). EU is always the
baseline (in `_core.md`), so it has no overlay file.

The rulebase version (`RULEBASE_VERSION`, default `2026-08`) and a "Rules last
verified" date show in the app footer. Bump `last_verified` in the frontmatter and
`RULEBASE_VERSION` when you revise the legal content.

---

## Local development

Prerequisites: Node 20+ and the [Vercel CLI](https://vercel.com/docs/cli)
(`npm i -g vercel`) to run the serverless functions locally.

```bash
npm install
cp .env.example .env            # fill in the values (see below)
```

Two processes:

```bash
vercel dev --listen 3000        # serves /api functions on :3000
npm run dev                     # Vite dev server on :5173, proxies /api to :3000
```

Open http://localhost:5173. (Alternatively `vercel dev` alone serves the built
frontend + functions on one port.)

Checks:

```bash
npm run typecheck               # tsc, whole project
npm run build                   # tsc + vite build
npm test                        # unit tests (parse + extract) — no API key needed
ANTHROPIC_API_KEY=sk-ant-... npm run test:acceptance   # live section-7 cases
```

---

## Environment variables

Set these in Vercel (Project → Settings → Environment Variables) and locally in
`.env`. See `.env.example` for the full list.

| Variable | Scope | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | server | Model calls. Never exposed to the browser. |
| `ANTHROPIC_MODEL` | server | Default `claude-sonnet-4-6`. Configurable so the model can be changed without a code edit. |
| `RULEBASE_VERSION` | server | Default `2026-08`. Shown in the footer + logged. |
| `SUPABASE_URL` | server | Supabase project URL (for logging + token verification). |
| `SUPABASE_SERVICE_ROLE_KEY` | server | Service-role key — full DB access, server-only. |
| `ADMIN_EMAILS` | server | Comma-separated emails allowed to see `/admin`. |
| `SLACK_WEBHOOK_URL` | server | Slack incoming webhook for "Send to Slack". |
| `VITE_SUPABASE_URL` | browser | Same project URL, for the client auth SDK. |
| `VITE_SUPABASE_ANON_KEY` | browser | Anon/publishable key — safe to ship; used only for magic-link auth. |

---

## Supabase setup

1. **Create a project** (or reuse Evolut's). Note the project URL, the anon
   (publishable) key, and the service-role key.
2. **Run the migration** — apply `supabase/migrations/0001_init.sql` via the SQL
   editor or `supabase db push`. It creates the `checks` table (id, created_at,
   user_email, mode, input_text_or_url, markets[], category, subscription_flag,
   top_verdict, response_json, model, rulebase_version), the indexes the
   rate-limit and admin queries need, and enables RLS with **no** client policies —
   the front end can never read the compliance log; only the server's service-role
   key can.
3. **Auth → URL configuration** — set Site URL to
   `https://compliance.evolutagency.com` and add it to the redirect allow-list (and
   `http://localhost:5173` for local dev).
4. **Restrict to `@evolutagency.com`.** The app already enforces the domain in the
   browser and server-side on every `/api` call. For defense in depth, add a
   **Before-User-Created auth hook** (or a DB trigger on `auth.users`) that rejects
   emails not ending in `@evolutagency.com`, and turn off open sign-ups if you'd
   rather pre-invite.

---

## Deploy to Vercel + DNS

1. **Import the repo** into Vercel. Framework preset: **Vite**. Build command
   `npm run build`, output `dist` (already set in `vercel.json`, which also bundles
   `/rules` into the functions and rewrites all non-`/api` routes to the SPA).
2. **Add the environment variables** above (Production + Preview).
3. **Deploy.** The functions in `/api` deploy automatically as serverless
   functions (60s max duration, configured in `vercel.json`).
4. **Add the custom domain** `compliance.evolutagency.com` (Project → Settings →
   Domains → Add).
5. **DNS record** — at the DNS provider for `evolutagency.com`, add:

   | Type | Name | Value | TTL |
   |---|---|---|---|
   | CNAME | `compliance` | `cname.vercel-dns.com` | Auto / 3600 |

   (It's a subdomain, so a CNAME is correct. Vercel will verify and issue the TLS
   certificate automatically once the record propagates.)
6. After the domain is live, confirm the Supabase Site URL / redirect URLs point at
   `https://compliance.evolutagency.com`.

---

## Acceptance tests (build spec section 7)

- **Tests 8 (bad-JSON path) and 9 (JS-heavy page → paste-mode suggestion)** run as
  unit tests with no API key: `npm test`. They cover `tolerantParse` (fence
  stripping, retry/raw-fallback trigger, verdict validation + severity sort) and the
  page extractor (readable-text extraction, SPA detection, entity decoding).
- **Tests 1–7** are live model checks in `tests/acceptance.ts`. Run with a key:
  `ANTHROPIC_API_KEY=sk-ant-... npm run test:acceptance`. They assert, e.g., doctor
  endorsement is PROHIBITED in EU/UK but market-divergent in US with `market_notes`
  populated; the Norwegian 80 µg vitamin-D cap; separate EU-Omnibus vs CH-PBV pricing
  findings; state-by-state US subscription framing that does **not** claim a federal
  Click-to-Cancel rule is in force; the Canadian NPN requirement; and UK drip pricing
  under the DMCC.

---

## Decisions & defaults (per "make sensible defaults, note them")

- **Inline styles retained.** The prototype's inline styles + injected `<style>`
  block were ported as-is (into `src/styles.ts` + components) rather than converted to
  Tailwind/CSS modules, to guarantee the rendered result is pixel-identical. The build
  spec explicitly allows either.
- **Model is env-configurable.** `ANTHROPIC_MODEL` defaults to the spec's
  `claude-sonnet-4-6` (temperature 0.2); `max_tokens` is 1500 for phrase mode and 4000
  for audit mode, per spec.
- **Parse hardening.** The prototype's `tolerantParse` is reused server-side and
  extended to validate/normalise each finding (drops unknown verdicts, severity-sorts).
  On bad JSON the runner retries **once** with a corrective instruction, then falls back
  to raw text — which the UI renders in the "Review" panel.
- **Rulebase assembly order.** `_core.md` (which contains verdict levels + output
  format, per spec) + selected overlays + hard instructions. EU is the implicit
  baseline.
- **Page fetcher is dependency-free.** `api/_lib/extract.ts` strips HTML without a
  readability library (fast serverless cold start), caps at ~15k words, reports
  truncation, and detects JS-rendered shells to suggest paste mode. Phase 2 could swap
  in a proper readability lib.
- **Rate limit** (30/hour/user) is a row-count over the last hour on the `checks`
  table — simple and adequate for an internal tool; not a strict token bucket.
- **Routing** is history-API based (`/`, `/admin`) with a Vercel SPA rewrite; the
  Admin API separately enforces `ADMIN_EMAILS`.
- **DB access** is entirely via the service-role key; RLS is on with no client
  policies, so compliance logs are never reachable from the browser.

---

## Phase 2 (noted, not built)

- Retrieval over the full EU claims register, GB register, and Health Canada claims
  database instead of prompt text.
- Automated quarterly rule refresh. Fast-moving areas to watch: Swiss PBV, Norwegian
  limits, Swedish practice, UK DMCC enforcement and 2026 subscription rules, US
  Click-to-Cancel rulemaking status.
- Multi-tenant / client-facing access. Internal-only for now.

---

_Pre-screening only — not legal advice. Route borderline or high-stakes items to the
compliance lead._
