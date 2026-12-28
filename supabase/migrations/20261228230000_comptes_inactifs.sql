-- Comptes inactifs : données effacées après 30 jours sans connexion (le compte et le profil restent).
-- Rappels par notification les jours 27, 28 et 29. Règle et liste des données : server/models/inactifs.model.js.
alter table public.auto_runs drop constraint auto_runs_kind_check;
alter table public.auto_runs add constraint auto_runs_kind_check check (kind in ('report', 'send', 'clean'));

create function public.menage_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid;
begin
  insert into public.auto_runs (kind) values ('clean') returning id into v_token;
  perform net.http_post(
    url := 'https://generateur-cv-delta-coral.vercel.app/api/matin',
    body := jsonb_build_object('token', v_token),
    timeout_milliseconds := 290000
  );
end;
$$;
revoke all on function public.menage_tick() from public, anon, authenticated;

-- Chaque jour à 10 h au Cameroun (9 h UTC). Arrêt : select cron.unschedule('comptes-inactifs');
select cron.schedule('comptes-inactifs', '0 9 * * *', 'select public.menage_tick()');
