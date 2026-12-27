-- « Chaque matin », étape 2 : candidatures automatiques, une par heure au plus.
-- Conception : docs/superpowers/specs/2026-12-27-chaque-matin-design.md

-- ─── Réglages ─────────────────────────────────────────────────────────────────
alter table public.auto_settings
  -- off : rapport seul ; test : les e-mails arrivent à la personne ; live : aux recruteurs
  add column apply_mode     text not null default 'off' check (apply_mode in ('off', 'test', 'live')),
  add column apply_max      integer not null default 5 check (apply_max between 1 and 8),
  add column consent_at     timestamptz,
  -- refus de Gmail de suite : pause à partir de 2
  add column apply_failures integer not null default 0,
  -- version du CV (cvs.updated_at) dont le PDF est prêt dans l'espace auto-cv
  add column pdf_for        timestamptz,
  add column last_seen_at   timestamptz not null default now(),
  add constraint auto_settings_consent check (apply_mode <> 'live' or consent_at is not null);
grant update (apply_mode, apply_max, consent_at, apply_failures, pdf_for, last_seen_at) on public.auto_settings to authenticated;

-- ─── File d'envoi : une ligne par personne, par offre et par mode ─────────────
create table public.auto_sends (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null references public.profiles (id) on delete cascade,
  mode        text not null check (mode in ('test', 'live')),
  offer_id    text not null,
  offer       jsonb not null check (jsonb_typeof(offer) = 'object'),
  url         text not null,
  to_email    text not null,
  score       integer not null,
  -- 'sending' est écrit avant l'envoi ; un résultat inconnu n'est jamais relancé
  status      text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped', 'unknown')),
  subject     text not null default '',
  body        text not null default '',
  note        text not null default '',
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  unique (user_id, offer_id, mode)
);
create index auto_sends_user_id_sent_at_idx on public.auto_sends (user_id, sent_at desc);
alter table public.auto_sends enable row level security;
revoke all on public.auto_sends from anon, authenticated;
grant select, delete on public.auto_sends to authenticated;
create policy "Envois : lecture des siens" on public.auto_sends
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Envois : suppression des siens" on public.auto_sends
  for delete to authenticated using (user_id = (select public.requesting_user_id()));

-- ─── PDF du CV : espace privé, dossier de la personne ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('auto-cv', 'auto-cv', false, 3145728, array['application/pdf'])
on conflict (id) do nothing;
create policy "PDF du matin : son dossier" on storage.objects
  for all to authenticated
  using (bucket_id = 'auto-cv' and (storage.foldername(name))[1] = (select public.requesting_user_id()))
  with check (bucket_id = 'auto-cv' and (storage.foldername(name))[1] = (select public.requesting_user_id()));

-- ─── Prochain envoi de chaque personne : un par heure, dans la limite du jour ─
create function public.envoi_claim(p_limit integer)
returns setof public.auto_sends
language sql
set search_path = ''
as $$
  with prochain as (
    select distinct on (q.user_id) q.id
    from public.auto_sends q
    join public.auto_settings s on s.user_id = q.user_id and s.apply_mode = q.mode
    join public.cvs c on c.id = s.cv_id and c.user_id = s.user_id
    where q.status = 'queued' and q.created_at > now() - interval '2 days'
      and s.enabled and s.apply_failures < 2 and s.last_seen_at > now() - interval '14 days'
      and s.pdf_for = c.updated_at
      and not exists (select 1 from public.auto_sends p where p.user_id = q.user_id and p.sent_at > now() - interval '55 minutes')
      and (select count(*) from public.auto_sends p where p.user_id = q.user_id and p.sent_at >= current_date) < s.apply_max
    order by q.user_id, q.score desc, q.created_at
  )
  update public.auto_sends a set status = 'sending', sent_at = now()
  where a.id in (select id from prochain limit p_limit) and a.status = 'queued'
  returning a.*;
$$;

-- ─── Minuteur des envois ──────────────────────────────────────────────────────
alter table public.auto_runs add column kind text not null default 'report' check (kind in ('report', 'send'));

create function public.envoi_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid;
begin
  update public.auto_sends set status = 'unknown', note = 'Envoi interrompu : vérifiez vos messages envoyés.'
  where status = 'sending' and sent_at < now() - interval '15 minutes';
  delete from public.auto_sends where created_at < now() - interval '60 days';

  if not exists (
    select 1 from public.auto_sends q
    join public.auto_settings s on s.user_id = q.user_id and s.apply_mode = q.mode
    where q.status = 'queued' and q.created_at > now() - interval '2 days' and s.enabled
  ) then
    return;
  end if;

  insert into public.auto_runs (kind) values ('send') returning id into v_token;
  perform net.http_post(
    url := 'https://generateur-cv-delta-coral.vercel.app/api/matin',
    body := jsonb_build_object('token', v_token),
    timeout_milliseconds := 290000
  );
end;
$$;

revoke all on function public.envoi_claim(integer) from public, anon, authenticated;
revoke all on function public.envoi_tick() from public, anon, authenticated;
grant execute on function public.envoi_claim(integer) to service_role;
