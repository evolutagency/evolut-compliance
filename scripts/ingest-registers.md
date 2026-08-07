# Ingesting the full claims registers

`api/_lib/registers.ts` currently ships a **curated seed subset** of the EU
Register of nutrition & health claims — enough to prove the source-grounding path,
not the whole register. To move from "seed" to "authoritative", replace
`EU_GB_HEALTH_CLAIMS` with the full official datasets and add a scheduled refresh.

## Sources (free, official, downloadable)

| Register | Where | Format |
|---|---|---|
| EU nutrition & health claims | European Commission — `ec.europa.eu/food/food-feed-portal/screen/health-claims/eu-register` | Downloadable table (authorised + non-authorised, with conditions) |
| GB nutrition & health claims | FSA — `www.gov.uk` GB register | Table (mirrors EU pre-2021 + GB divergences) |
| Health Canada NHP / licensed claims | Health Canada — Licensed Natural Health Products Database (LNHPD) + monographs | Searchable DB / bulk export |
| Norway limits | Lovdata — kosttilskuddforskriften + annexes | HTML/PDF |
| Switzerland | FSVO permitted-claims list; PBV | HTML/PDF |
| US FDA authorized/qualified health claims | FDA — 21 CFR 101.72–101.83 + qualified-claim letters | HTML/PDF (finite list) |
| US Prop 65 | OEHHA chemical list | CSV |

## Steps

1. **Download** the EU + GB register tables (CSV/XLSX).
2. **Transform** each row into the `AuthorisedClaim` shape in `registers.ts`:
   `{ nutrient, keywords[], status, claim, conditions?, register, source }`.
   - `keywords` = lowercased nutrient synonyms to match in copy.
   - `status` = `"authorised"` or `"non_authorised"` (rejected / on-hold / not listed).
   - `claim` = the exact authorised wording (or the "no authorised claim" note).
   - `source` = a stable citation string + the register URL.
3. **Emit** a generated `registers.generated.ts` and import it in place of the inline seed.
4. **Stamp** each entry with a `retrieved` date; surface "register as of <date>" in the finding.
5. **Schedule** a monthly refresh (Vercel Cron or a GitHub Action) that re-runs the
   transform and opens a PR on any diff — the registers change.

## Why this matters

Once the full registers are loaded, the deterministic lookup in `registerContextBlock`
answers "is this an authorised claim / is this ingredient on the register" from the
**source of record**, not the model's memory — which is the single biggest accuracy
lever for health-claim compliance. The model then grounds and cites against that text,
and the self-check (`verify.ts`) confirms the citation exists before the finding is
shown without a "Not verified" tag.

## Beyond registers

The same pattern extends to the statute texts (EUR-Lex, Lovdata, PBV, DMCC, DSHEA/FTC
guides). Chunk them, store with effective dates, retrieve the relevant provisions per
check, and require the model to quote + cite from the retrieved passages. That is the
full Phase-2 RAG build the README describes.
