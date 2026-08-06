-- ClaimCheck logging table. Every /api/check request is logged here server-side
-- (section 6 of the build spec). All reads and writes go through the service-role
-- key from the serverless functions, so RLS is enabled with no permissive
-- policies for anon/authenticated roles — the service role bypasses RLS.

create table if not exists public.checks (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  user_email        text not null,
  mode              text not null,
  input_text_or_url text,
  markets           text[] not null default '{}',
  category          text,
  subscription_flag boolean not null default false,
  top_verdict       text,
  response_json     jsonb,
  model             text,
  rulebase_version  text
);

-- Rate-limit lookup: checks per user in the last hour.
create index if not exists checks_user_email_created_at_idx
  on public.checks (user_email, created_at desc);

-- Admin dashboard: recent checks, newest first.
create index if not exists checks_created_at_idx
  on public.checks (created_at desc);

alter table public.checks enable row level security;

-- No policies are defined: browser clients (anon / authenticated) cannot read or
-- write this table directly. Only the server's service-role key can, which
-- bypasses RLS. This keeps compliance logs out of reach of the front end.
