-- douzCv : « Chaque matin », rapport quotidien des offres (7 h au Cameroun, 6 h UTC).
-- Conception : docs/superpowers/specs/2026-12-27-chaque-matin-design.md

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ─── Réglages : une ligne par personne ────────────────────────────────────────
create table public.auto_settings (
  user_id     text primary key references public.profiles (id) on delete cascade,
  enabled     boolean not null default false,
  cv_id       uuid,
  country     text not null default 'Cameroun' check (length(country) between 1 and 60),
  -- ville vide = tout le pays
  city        text not null default '' check (length(city) <= 60),
  remote      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (cv_id, user_id) references public.cvs (id, user_id) on delete set null (cv_id)
);
create index auto_settings_cv_id_user_id_idx on public.auto_settings (cv_id, user_id);
create trigger auto_settings_set_updated_at before update on public.auto_settings
  for each row execute function public.set_updated_at();

-- ─── Rapports : un par personne et par jour, écrits par le serveur ────────────
create table public.auto_reports (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null references public.profiles (id) on delete cascade,
  day           date not null,
  status        text not null default 'running' check (status in ('running', 'done')),
  attempts      integer not null default 1,
  claimed_at    timestamptz not null default now(),
  title         text not null default '',
  body          text not null default '',
  offers        jsonb not null default '[]'::jsonb check (jsonb_typeof(offers) = 'array'),
  -- 'sending' est écrit avant l'envoi : un e-mail au résultat inconnu n'est jamais relancé
  email_status  text not null default 'none' check (email_status in ('none', 'sending', 'sent', 'failed')),
  created_at    timestamptz not null default now(),
  unique (user_id, day)
);

-- ─── Jetons du minuteur : usage unique, invisibles des utilisateurs ───────────
create table public.auto_runs (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  used_at     timestamptz
);

-- ─── Droits ───────────────────────────────────────────────────────────────────
alter table public.auto_settings enable row level security;
alter table public.auto_reports  enable row level security;
alter table public.auto_runs     enable row level security;
revoke all on public.auto_settings, public.auto_reports, public.auto_runs from anon, authenticated;

-- Pendant l'essai, pas de création par l'utilisateur : seul un compte invité a une ligne et voit l'onglet.
grant select, delete on public.auto_settings, public.auto_reports to authenticated;
grant update (enabled, cv_id, country, city, remote) on public.auto_settings to authenticated;

create policy "Matin : lecture de ses réglages" on public.auto_settings
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Matin : modification de ses réglages" on public.auto_settings
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));
create policy "Matin : suppression de ses réglages" on public.auto_settings
  for delete to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Matin : lecture de ses rapports" on public.auto_reports
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Matin : suppression de ses rapports" on public.auto_reports
  for delete to authenticated using (user_id = (select public.requesting_user_id()));

-- ─── Personnes à servir : réservation atomique, reprise après 6 minutes ───────
create function public.matin_claim(p_day date, p_limit integer)
returns setof public.auto_reports
language sql
set search_path = ''
as $$
  insert into public.auto_reports (user_id, day)
  select s.user_id, p_day
  from public.auto_settings s
  left join public.auto_reports r on r.user_id = s.user_id and r.day = p_day
  where s.enabled
    and (r.id is null or (r.status = 'running' and r.attempts < 3 and r.claimed_at < now() - interval '6 minutes'))
  order by s.created_at
  limit p_limit
  on conflict (user_id, day) do update
    set claimed_at = now(), attempts = auto_reports.attempts + 1
    where auto_reports.status = 'running' and auto_reports.claimed_at < now() - interval '6 minutes'
  returning *;
$$;

-- ─── Passage du minuteur : ne fait rien s'il ne reste personne à servir ───────
create function public.matin_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid;
begin
  delete from public.auto_reports where day < current_date - 60;
  delete from public.auto_runs where created_at < now() - interval '2 days';

  if not exists (
    select 1 from public.auto_settings s
    left join public.auto_reports r on r.user_id = s.user_id and r.day = current_date
    where s.enabled
      and (r.id is null or (r.status = 'running' and r.attempts < 3 and r.claimed_at < now() - interval '6 minutes'))
  ) then
    return;
  end if;

  insert into public.auto_runs default values returning id into v_token;
  perform net.http_post(
    url := 'https://generateur-cv-delta-coral.vercel.app/api/matin',
    body := jsonb_build_object('token', v_token),
    timeout_milliseconds := 290000
  );
end;
$$;

revoke all on function public.matin_claim(date, integer) from public, anon, authenticated;
revoke all on function public.matin_tick() from public, anon, authenticated;
grant execute on function public.matin_claim(date, integer) to service_role;
