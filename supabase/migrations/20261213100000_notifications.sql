-- douzCv : messages envoyés depuis le panneau Administration (lecture seule pour les utilisateurs).
-- user_id renseigné = message pour cet utilisateur ; user_id vide (null) = message pour tout le monde.
-- Écrit uniquement par le serveur (clé secrète). « Lu / non lu » est gardé dans le compte Clerk.

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     text check (user_id is null or length(trim(user_id)) > 0),
  title       text not null check (length(trim(title)) between 1 and 120),
  body        text not null check (length(trim(body)) between 1 and 2000),
  created_at  timestamptz not null default now()
);

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

create policy "Notifications : lecture de ses messages et des messages pour tous" on public.notifications
  for select to authenticated using (user_id is null or user_id = public.requesting_user_id());
