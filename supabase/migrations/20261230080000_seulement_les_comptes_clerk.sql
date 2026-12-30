-- douzCv : seuls les comptes Clerk entrent (accord de l'utilisateur le 30/12/2026).
-- L'inscription directe par e-mail de Supabase Auth est ouverte par défaut : un compte créé là était reconnu ici,
-- sans apparaître dans l'administration ni pouvoir y être bloqué. Un identifiant Clerk commence toujours par « user_ ».
create or replace function public.requesting_user_id() returns text
language sql stable set search_path = ''
as $$ select case when auth.jwt() ->> 'sub' like 'user\_%' then auth.jwt() ->> 'sub' end $$;

-- Ces deux lectures ne demandaient que d'être « connecté », quel que soit le compte.
alter policy "Offres : lecture par les utilisateurs connectés" on public.job_offers
  using ((select public.requesting_user_id()) is not null);
alter policy "Notifications : lecture de ses messages et des messages pour to" on public.notifications
  using ((select public.requesting_user_id()) is not null and (user_id is null or user_id = (select public.requesting_user_id())));

-- Droits que l'application n'utilise pas. TRUNCATE vide une table sans tenir compte des règles par ligne.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
