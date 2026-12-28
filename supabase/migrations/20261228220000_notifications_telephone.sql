-- Notifications sur le téléphone ou l'ordinateur : appareils des personnes qui ont accepté.
-- L'adresse (endpoint) permet d'écrire à l'appareil : elle est enregistrée et lue par le serveur seulement.
create table public.push_subscriptions (
  endpoint    text primary key check (length(endpoint) between 20 and 1000),
  user_id     text not null references public.profiles (id) on delete cascade,
  p256dh      text not null check (length(p256dh) between 80 and 100),
  auth        text not null check (length(auth) between 20 and 30),
  device      text not null default '' check (length(device) <= 20),
  created_at  timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
-- Se déconnecter retire l'appareil : la personne ne voit et n'efface que les siens.
grant select (endpoint, user_id), delete on public.push_subscriptions to authenticated;
create policy "Appareils : lecture des siens" on public.push_subscriptions
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Appareils : suppression des siens" on public.push_subscriptions
  for delete to authenticated using (user_id = (select public.requesting_user_id()));

-- Paire de clés qui signe les envois, créée une seule fois par le serveur. Aucun accès depuis le navigateur.
create table public.push_keys (
  id           boolean primary key default true check (id),
  public_key   text not null,
  private_key  text not null,
  created_at   timestamptz not null default now()
);
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;
