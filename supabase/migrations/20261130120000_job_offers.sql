-- Catalogue public des offres d'emploi collectées par le robot (scripts/collect-jobs.mjs).
-- Aucune donnée personnelle de candidat ici : CV et candidatures restent dans le navigateur.

create table if not exists public.job_offers (
  id              text primary key,                 -- « source:identifiant » stable
  source          text not null,                    -- 'jobinfocamer', 'cameroondesks', 'remotive'…
  source_label    text,
  source_url      text not null,
  title           text not null,
  company         text,
  city            text,
  country         text,
  contract_type   text,
  description     text,
  published_at    timestamptz not null,             -- date de publication réelle
  deadline        date,                             -- date limite si trouvée dans l'annonce
  apply_email     text,
  apply_phone     text,                             -- format +2376XXXXXXXX
  apply_whatsapp  boolean not null default false,
  apply_url       text,
  apply_channel   text not null default 'site' check (apply_channel in ('email', 'whatsapp', 'site')),
  fingerprint     text not null,                    -- titre + entreprise + ville normalisés
  collected_at    timestamptz not null default now()
);

create index if not exists job_offers_published_at_idx on public.job_offers (published_at desc);
create index if not exists job_offers_fingerprint_idx on public.job_offers (fingerprint);

-- Sécurité : RLS activée ; lecture publique, aucune écriture publique.
alter table public.job_offers enable row level security;

drop policy if exists "Lecture publique des offres" on public.job_offers;
create policy "Lecture publique des offres"
  on public.job_offers
  for select
  to anon, authenticated
  using (true);

-- Droits explicites (l'exposition automatique des nouvelles tables peut être désactivée sur le projet).
grant select on public.job_offers to anon, authenticated;
grant select, insert, update, delete on public.job_offers to service_role;
