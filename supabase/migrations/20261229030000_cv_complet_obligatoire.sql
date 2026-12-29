-- Un CV sous 100 % ne sert ni aux candidatures, ni à Recrutement, ni à l'envoi automatique, même en écrivant ici sans passer par l'application.
-- Gmail n'est pas visible d'ici : le serveur le vérifie avant chaque recherche et chaque envoi (matin.controller.js).

-- Même règle que getCvCompleteness (douzcv-react/src/controllers/cvCompletenessController.js) : changer les deux ensemble.
create function public.cv_complet(contenu jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- Espaces spéciaux (insécable, fine…) ramenés à l'espace simple, comme trim() en JavaScript.
  with n as (select regexp_replace(contenu::text, '[\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]', ' ', 'g')::jsonb as cv),
  c as (
    select cv -> 'personalInfo' as info,
      case when jsonb_typeof(cv -> 'experiences') = 'array' then cv -> 'experiences' else '[]' end as experiences,
      case when jsonb_typeof(cv -> 'education') = 'array' then cv -> 'education' else '[]' end as education,
      case when jsonb_typeof(cv -> 'skills') = 'array' then cv -> 'skills' else '[]' end as skills
    from n
  )
  select coalesce((
    select info ->> 'firstName' ~ '\S' and info ->> 'lastName' ~ '\S' and info ->> 'title' ~ '\S'
      and info ->> 'email' ~ '^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$'
      and length(regexp_replace(info ->> 'phone', '[^0-9]', '', 'g')) >= 8
      and regexp_replace(info ->> 'summary', '<[^>]*>|&nbsp;', ' ', 'g') ~ '\S'
      and exists (
        select 1 from jsonb_array_elements(experiences) e
        where e ->> 'title' ~ '\S' and e ->> 'company' ~ '\S' and e ->> 'startDate' ~ '\S'
          and length(regexp_replace(regexp_replace(e ->> 'description', '<[^>]*>|&nbsp;', ' ', 'g'), '^\s+|\s+$', '', 'g')) > 20
      )
      and exists (select 1 from jsonb_array_elements(education) e where e ->> 'degree' ~ '\S' and e ->> 'school' ~ '\S')
      and (select count(*) from jsonb_array_elements_text(skills) s where s ~ '\S') >= 3
    from c
  ), false);
$$;

create function public.exiger_cv_complet()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  contenu jsonb;
begin
  if tg_table_name = 'auto_settings' then
    select c.content into contenu from public.cvs c where c.id = new.cv_id;
  else
    contenu := new.content;
  end if;
  if not public.cv_complet(contenu) then
    raise exception 'Ce CV n’est pas rempli à 100 %%. Terminez-le d’abord dans l’éditeur.' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function public.cv_complet(jsonb), public.exiger_cv_complet() from public, anon, authenticated;
grant execute on function public.cv_complet(jsonb) to authenticated, service_role;

create trigger public_cvs_complet before insert or update on public.public_cvs
  for each row execute function public.exiger_cv_complet();

-- Seulement au moment du choix : un CV déjà choisi reste modifiable, même s'il redevient incomplet (l'application le met en pause).
create trigger cvs_choix_complet_insert before insert on public.cvs
  for each row when (new.is_application_cv) execute function public.exiger_cv_complet();
create trigger cvs_choix_complet_update before update of is_application_cv on public.cvs
  for each row when (new.is_application_cv and not old.is_application_cv) execute function public.exiger_cv_complet();

-- À l'activation ou au changement de CV. Le CV supprimé (cv_id vidé par la base) et le bouton « Arrêter » passent toujours.
create trigger auto_settings_complet_insert before insert on public.auto_settings
  for each row when (new.enabled) execute function public.exiger_cv_complet();
create trigger auto_settings_complet_update before update of enabled, cv_id on public.auto_settings
  for each row when (new.enabled and (not old.enabled or (new.cv_id is not null and new.cv_id is distinct from old.cv_id)))
  execute function public.exiger_cv_complet();
