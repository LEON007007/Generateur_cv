-- Candidatures automatiques : en pause après 48 h sans ouvrir douzCv (14 jours avant). Seul ce délai change.
-- Même durée que applyPause (serveur) et le texte de l'onglet « Envoi automatique ».
create or replace function public.envoi_claim(p_limit integer)
returns setof public.auto_sends
language sql
set search_path = ''
as $$
  with prochain as (
    select distinct on (q.user_id) q.id
    from public.auto_sends q
    join public.auto_settings s on s.user_id = q.user_id and s.apply_mode = q.mode
    join public.cvs c on c.id = s.cv_id and c.user_id = s.user_id
    where q.status = 'queued' and q.created_at > now() - interval '2 days'
      and s.enabled and s.apply_failures < 2 and s.last_seen_at > now() - interval '48 hours'
      and s.pdf_for = c.updated_at
      and not exists (select 1 from public.auto_sends p where p.user_id = q.user_id and p.sent_at > now() - interval '55 minutes')
      and (select count(*) from public.auto_sends p where p.user_id = q.user_id and p.sent_at >= current_date) < s.apply_max
    order by q.user_id, q.score desc, q.created_at
  )
  update public.auto_sends a set status = 'sending', sent_at = now()
  where a.id in (select id from prochain limit p_limit) and a.status = 'queued'
  returning a.*;
$$;
