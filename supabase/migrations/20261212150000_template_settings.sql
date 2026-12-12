-- douzCv : réglages des modèles de CV, modifiés depuis le panneau Administration.
-- Une ligne par modèle réglé (identifiant du modèle dans le code, ex. « L'Exécutif »).
-- Colonne vide (null) = valeur par défaut du code. Écrit uniquement par le serveur (clé secrète).

create table public.template_settings (
  template_id  text primary key check (length(trim(template_id)) > 0),
  hidden       boolean not null default false,
  position     integer check (position is null or position >= 0),
  title        text check (title is null or length(title) <= 80),
  badge        text check (badge is null or length(badge) <= 30),
  updated_at   timestamptz not null default now()
);

create trigger template_settings_set_updated_at before update on public.template_settings
  for each row execute function public.set_updated_at();

alter table public.template_settings enable row level security;
revoke all on public.template_settings from anon, authenticated;
grant select on public.template_settings to anon, authenticated;

-- Le site lit les réglages (même avant connexion) ; personne n'écrit sauf le serveur.
create policy "Réglages des modèles : lecture publique" on public.template_settings
  for select to anon, authenticated using (true);
