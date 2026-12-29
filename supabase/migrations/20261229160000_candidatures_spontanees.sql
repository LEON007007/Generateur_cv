-- Candidatures spontanées : écrire aussi aux entreprises qui recrutent pour un autre poste, seulement si la personne l'active.
alter table public.auto_settings add column apply_open boolean not null default false;
grant insert (apply_open), update (apply_open) on public.auto_settings to authenticated;
