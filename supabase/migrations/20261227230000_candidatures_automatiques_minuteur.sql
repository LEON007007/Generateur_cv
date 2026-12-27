-- Candidatures automatiques : un passage par heure, de 8 h 10 à 18 h 10 au Cameroun (7 h 10 à 17 h 10 UTC).
-- Arrêt : select cron.unschedule('candidatures-automatiques');
select cron.schedule('candidatures-automatiques', '10 7-17 * * *', 'select public.envoi_tick()');
