-- « Chaque matin » : passage toutes les 5 minutes de 6 h 00 à 6 h 55 UTC (7 h au Cameroun).
-- matin_tick() ne fait rien quand tout le monde est servi. Arrêt : select cron.unschedule('chaque-matin');
select cron.schedule('chaque-matin', '*/5 6 * * *', 'select public.matin_tick()');
