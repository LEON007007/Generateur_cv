-- douzCv : catalogue d'offres scrapées, suivi des candidatures et historique des emails.

-- ─── Catalogue partagé des offres ─────────────────────────────────────────────
-- Écrit uniquement par le serveur (clé secrète Supabase, qui contourne la RLS).
-- Lisible par tout utilisateur connecté.

create table public.job_offers (
  id                  text primary key,                 -- ex. "jic_45058", "remotive_123"
  source              text not null,
  url                 text not null unique check (url ~* '^https?://'),
  title               text not null,
  company             text not null default '',
  city                text not null default '',
  country             text not null default '',
  contract_type       text not null default '',
  description         text not null default '',
  contact_emails      text[] not null default '{}',
  published_at        date,
  expires_at          date,
  details_fetched_at  timestamptz,
  first_seen_at       timestamptz not null default now(),
  last_seen_at        timestamptz not null default now()
);

create index job_offers_published_at_idx on public.job_offers (published_at desc);
create index job_offers_source_idx on public.job_offers (source);

alter table public.job_offers enable row level security;
revoke all on public.job_offers from anon;
grant select on public.job_offers to authenticated;

create policy "Offres : lecture par les utilisateurs connectés" on public.job_offers
  for select to authenticated using (true);

-- ─── Candidatures : lien vers l'offre et suivi ────────────────────────────────

-- job_offer_id sans clé étrangère : une offre suivie reste valable même si elle n'est pas
-- (encore) dans le catalogue, ou si elle en est purgée plus tard.
alter table public.applications
  add column job_offer_id      text,
  add column contact_email     text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add column applied_at        timestamptz,
  add column next_follow_up_at date,
  add column notes             text not null default '';

create index applications_job_offer_id_idx on public.applications (job_offer_id);

-- ─── Historique des emails envoyés pour une candidature ───────────────────────

create table public.application_emails (
  id                uuid primary key default gen_random_uuid(),
  user_id           text not null default public.requesting_user_id()
                    references public.profiles (id) on delete cascade,
  application_id    uuid not null references public.applications (id) on delete cascade,
  to_email          text not null check (to_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject           text not null default '',
  body              text not null default '',
  -- gmail_compose : ouvert dans Gmail (phase 1) ; gmail_api : envoyé directement (phase 2)
  channel           text not null default 'gmail_compose' check (channel in ('gmail_compose', 'gmail_api', 'mailto')),
  status            text not null default 'opened' check (status in ('opened', 'sent', 'failed')),
  gmail_message_id  text,
  error             text,
  created_at        timestamptz not null default now(),
  sent_at           timestamptz
);

create index application_emails_user_id_idx on public.application_emails (user_id);
create index application_emails_application_id_idx on public.application_emails (application_id);

alter table public.application_emails enable row level security;
revoke all on public.application_emails from anon;
grant select, insert, update, delete on public.application_emails to authenticated;

-- La candidature visée doit appartenir à l'utilisateur.
create policy "Email : lecture par son propriétaire" on public.application_emails
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Email : création par son propriétaire" on public.application_emails
  for insert to authenticated with check (
    user_id = (select public.requesting_user_id())
    and exists (select 1 from public.applications a
                where a.id = application_id and a.user_id = (select public.requesting_user_id()))
  );
create policy "Email : modification par son propriétaire" on public.application_emails
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));
create policy "Email : suppression par son propriétaire" on public.application_emails
  for delete to authenticated using (user_id = (select public.requesting_user_id()));
