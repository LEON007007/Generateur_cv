-- « À valider » : recruteur joignable seulement par une adresse gratuite (Gmail, Yahoo…).
-- Le message est prêt, mais rien ne part sans le clic de la personne : envoi_claim ne prend que les lignes 'queued'.
alter table public.auto_sends
  drop constraint auto_sends_status_check,
  add constraint auto_sends_status_check check (status in ('review', 'queued', 'sending', 'sent', 'failed', 'skipped', 'unknown'));
