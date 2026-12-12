-- GPT Images connector. Runs in the evolut-creative-planner project, whose staff
-- logins it reuses. Only the gpt-images edge function (service role) has access.

create table public.gpt_images_grants (
  hash text primary key,
  kind text not null check (kind in ('code', 'refresh')),
  user_id uuid not null references auth.users (id) on delete cascade,
  data jsonb not null default '{}',
  expires_at timestamptz not null
);
create index gpt_images_grants_user on public.gpt_images_grants (user_id);
create index gpt_images_grants_expires on public.gpt_images_grants (expires_at);

create table public.gpt_images_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  prompt text not null,
  model text not null,
  size text not null,
  quality text not null,
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  path text,
  tokens integer,
  created_at timestamptz not null default now()
);
create index gpt_images_log_created on public.gpt_images_log (created_at);
create index gpt_images_log_user on public.gpt_images_log (user_id, created_at);

create table public.gpt_images_logins (
  email text not null,
  attempted_at timestamptz not null default now()
);
create index gpt_images_logins_email on public.gpt_images_logins (email, attempted_at);

alter table public.gpt_images_grants enable row level security;
alter table public.gpt_images_log enable row level security;
alter table public.gpt_images_logins enable row level security;
revoke all on public.gpt_images_grants, public.gpt_images_log, public.gpt_images_logins from anon, authenticated;
grant select, insert, update, delete on public.gpt_images_grants, public.gpt_images_log, public.gpt_images_logins to service_role;

comment on table public.gpt_images_grants is 'GPT Images connector: hashed login codes and refresh tokens.';
comment on table public.gpt_images_log is 'GPT Images connector: one row per image, used for daily limits.';
comment on table public.gpt_images_logins is 'GPT Images connector: recent login attempts, used to slow password guessing.';

-- Allows 10 attempts per email in 15 minutes. Also clears old rows.
create function public.gpt_images_allow_login(p_email text)
returns boolean language plpgsql set search_path = '' as $$
declare recent integer;
begin
  perform pg_advisory_xact_lock(hashtext('gpt_images_login:' || p_email));
  delete from public.gpt_images_logins where attempted_at < now() - interval '1 day';
  delete from public.gpt_images_grants where expires_at < now();
  select count(*) into recent from public.gpt_images_logins
    where email = p_email and attempted_at > now() - interval '15 minutes';
  if recent >= 10 then return false; end if;
  insert into public.gpt_images_logins (email) values (p_email);
  return true;
end $$;

-- Checks the daily limits and books one image in a single step, so requests
-- sent at the same moment cannot go over the limit. Failed images do not count.
create function public.gpt_images_reserve(
  p_user uuid, p_prompt text, p_model text, p_size text, p_quality text,
  p_user_limit integer, p_team_limit integer
) returns jsonb language plpgsql set search_path = '' as $$
declare
  day_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  by_user integer;
  by_team integer;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('gpt_images_reserve'));
  select count(*) filter (where user_id = p_user), count(*) into by_user, by_team
    from public.gpt_images_log where created_at >= day_start and status <> 'failed';
  if by_user >= p_user_limit then return jsonb_build_object('limit', 'user'); end if;
  if by_team >= p_team_limit then return jsonb_build_object('limit', 'team'); end if;
  insert into public.gpt_images_log (user_id, prompt, model, size, quality)
    values (p_user, p_prompt, p_model, p_size, p_quality) returning id into new_id;
  return jsonb_build_object('id', new_id);
end $$;

revoke all on function public.gpt_images_allow_login(text) from public, anon, authenticated;
revoke all on function public.gpt_images_reserve(uuid, text, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.gpt_images_allow_login(text) to service_role;
grant execute on function public.gpt_images_reserve(uuid, text, text, text, text, integer, integer) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gpt-images', 'gpt-images', false, 20971520, array['image/jpeg']);
