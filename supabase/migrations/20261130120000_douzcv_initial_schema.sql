-- douzCv : schéma initial (authentification Clerk via Supabase Third-Party Auth)
-- L'identifiant utilisateur est l'identifiant Clerk (claim `sub`, ex. "user_2abc..."), stocké en text.

-- ─── Utilitaires ──────────────────────────────────────────────────────────────

-- Identifiant Clerk de l'utilisateur qui fait la requête (null si anonyme).
create or replace function public.requesting_user_id()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() ->> 'sub', '')
$$;

-- Met à jour automatiquement la colonne updated_at.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create type public.application_status as enum ('interested', 'applied', 'interview', 'offer', 'rejected');

-- ─── Profils ──────────────────────────────────────────────────────────────────

create table public.profiles (
  id          text primary key default public.requesting_user_id(),
  full_name   text not null default '',
  email       text,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ─── CV ───────────────────────────────────────────────────────────────────────
-- `content` contient personalInfo, experiences, education, skills, languages
-- (même forme que le store Zustand, pour une synchronisation directe).

create table public.cvs (
  id                 uuid primary key default gen_random_uuid(),
  user_id            text not null default public.requesting_user_id()
                     references public.profiles (id) on delete cascade,
  title              text not null default 'Mon CV',
  template           text not null default 'L''Exécutif',
  accent_color       text not null default '#1B3041' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  font_family        text not null default 'Inter',
  spacing            text not null default 'normal' check (spacing in ('compact', 'normal', 'spacious')),
  content            jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  -- CV choisi pour débloquer l'espace Candidatures (un seul par utilisateur)
  is_application_cv  boolean not null default false,
  application_cv_selected_at timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, user_id)
);

create index cvs_user_id_idx on public.cvs (user_id);
create unique index cvs_one_application_cv_per_user on public.cvs (user_id) where is_application_cv;

-- ─── Lettres de motivation ────────────────────────────────────────────────────
-- `content` reprend l'objet coverLetter du store (jobTitle, body, signatureName...).

create table public.cover_letters (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null default public.requesting_user_id()
              references public.profiles (id) on delete cascade,
  cv_id       uuid,
  content     jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- le CV lié doit appartenir au même utilisateur
  foreign key (cv_id, user_id) references public.cvs (id, user_id) on delete set null (cv_id)
);

create index cover_letters_user_id_idx on public.cover_letters (user_id);
create index cover_letters_cv_id_user_id_idx on public.cover_letters (cv_id, user_id);

-- ─── Candidatures ─────────────────────────────────────────────────────────────

create table public.applications (
  id                 uuid primary key default gen_random_uuid(),
  user_id            text not null default public.requesting_user_id()
                     references public.profiles (id) on delete cascade,
  cv_id              uuid,
  status             public.application_status not null default 'interested',
  title              text not null check (length(trim(title)) > 0),
  company            text not null default '',
  city               text not null default 'Cameroun',
  url                text check (url is null or url ~* '^https?://'),
  source             text,
  description        text not null default '',
  published_at       date,
  -- résultat de l'analyse IA (score, summary, strengths, gaps, suggestions...)
  analysis           jsonb check (analysis is null or jsonb_typeof(analysis) = 'object'),
  applied_to_cv_at   timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  foreign key (cv_id, user_id) references public.cvs (id, user_id) on delete set null (cv_id)
);

create index applications_user_id_status_idx on public.applications (user_id, status);
create index applications_cv_id_user_id_idx on public.applications (cv_id, user_id);

-- ─── Triggers updated_at ──────────────────────────────────────────────────────

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger cvs_set_updated_at before update on public.cvs
  for each row execute function public.set_updated_at();
create trigger cover_letters_set_updated_at before update on public.cover_letters
  for each row execute function public.set_updated_at();
create trigger applications_set_updated_at before update on public.applications
  for each row execute function public.set_updated_at();

-- ─── Droits et RLS ────────────────────────────────────────────────────────────
-- Aucun accès anonyme : toutes les données sont privées à leur propriétaire.

revoke all on public.profiles, public.cvs, public.cover_letters, public.applications from anon;
grant select, insert, update, delete on public.profiles, public.cvs, public.cover_letters, public.applications to authenticated;

alter table public.profiles      enable row level security;
alter table public.cvs           enable row level security;
alter table public.cover_letters enable row level security;
alter table public.applications  enable row level security;

create policy "Profil : lecture par son propriétaire" on public.profiles
  for select to authenticated using (id = (select public.requesting_user_id()));
create policy "Profil : création par son propriétaire" on public.profiles
  for insert to authenticated with check (id = (select public.requesting_user_id()));
create policy "Profil : modification par son propriétaire" on public.profiles
  for update to authenticated
  using (id = (select public.requesting_user_id()))
  with check (id = (select public.requesting_user_id()));
create policy "Profil : suppression par son propriétaire" on public.profiles
  for delete to authenticated using (id = (select public.requesting_user_id()));

create policy "CV : lecture par son propriétaire" on public.cvs
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "CV : création par son propriétaire" on public.cvs
  for insert to authenticated with check (user_id = (select public.requesting_user_id()));
create policy "CV : modification par son propriétaire" on public.cvs
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));
create policy "CV : suppression par son propriétaire" on public.cvs
  for delete to authenticated using (user_id = (select public.requesting_user_id()));

create policy "Lettre : lecture par son propriétaire" on public.cover_letters
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Lettre : création par son propriétaire" on public.cover_letters
  for insert to authenticated with check (user_id = (select public.requesting_user_id()));
create policy "Lettre : modification par son propriétaire" on public.cover_letters
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));
create policy "Lettre : suppression par son propriétaire" on public.cover_letters
  for delete to authenticated using (user_id = (select public.requesting_user_id()));

create policy "Candidature : lecture par son propriétaire" on public.applications
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Candidature : création par son propriétaire" on public.applications
  for insert to authenticated with check (user_id = (select public.requesting_user_id()));
create policy "Candidature : modification par son propriétaire" on public.applications
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));
create policy "Candidature : suppression par son propriétaire" on public.applications
  for delete to authenticated using (user_id = (select public.requesting_user_id()));

-- ─── Stockage : avatars et signatures (privés) ────────────────────────────────
-- Chemin attendu : <clerk_user_id>/<fichier>, ex. "user_2abc/avatar.png".

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars',    'avatars',    false, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('signatures', 'signatures', false, 1048576, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

create policy "Fichiers : lecture de son dossier" on storage.objects
  for select to authenticated
  using (bucket_id in ('avatars', 'signatures')
         and (storage.foldername(name))[1] = (select public.requesting_user_id()));
create policy "Fichiers : ajout dans son dossier" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('avatars', 'signatures')
              and (storage.foldername(name))[1] = (select public.requesting_user_id()));
create policy "Fichiers : modification dans son dossier" on storage.objects
  for update to authenticated
  using (bucket_id in ('avatars', 'signatures')
         and (storage.foldername(name))[1] = (select public.requesting_user_id()))
  with check (bucket_id in ('avatars', 'signatures')
              and (storage.foldername(name))[1] = (select public.requesting_user_id()));
create policy "Fichiers : suppression dans son dossier" on storage.objects
  for delete to authenticated
  using (bucket_id in ('avatars', 'signatures')
         and (storage.foldername(name))[1] = (select public.requesting_user_id()));
