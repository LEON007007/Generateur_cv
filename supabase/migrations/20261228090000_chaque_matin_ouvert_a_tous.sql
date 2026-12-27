-- « Chaque matin » ouvert à tous : chacun crée sa ligne de réglages en activant la fonction (éteinte par défaut).
grant insert (user_id, enabled, cv_id, country, city, remote, apply_mode, apply_max, consent_at, apply_failures, pdf_for, last_seen_at) on public.auto_settings to authenticated;
create policy "Matin : création de ses réglages" on public.auto_settings
  for insert to authenticated with check (user_id = (select public.requesting_user_id()));
