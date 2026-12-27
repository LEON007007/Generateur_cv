-- douzCv : espace recrutement (accord de l'utilisateur le 28/12/2026).
-- public_cvs    : copies de CV que leur propriétaire rend visibles aux membres connectés.
-- conversations : une discussion entre celui qui cherche (seeker) et celui qui a partagé son CV (candidate).
-- messages      : texte seulement, jamais modifiable.
-- chat_blocks   : qui a bloqué qui.
-- chat_reports  : signalements, avec une copie des derniers messages ; lus par l'Administration seulement.
-- Aucun accès sans compte. Les membres n'écrivent dans la discussion que par les fonctions recrut_*.

create function public.recrut_norm(p text) returns text
language sql immutable parallel safe set search_path = ''
as $$ select translate(lower(coalesce(p, '')), 'àâäáãéèêëîïíìôöóòõùûüúçñ’', 'aaaaaeeeeiiiiooooouuuucn''') $$;

-- Mots utiles d'une recherche ; les mots longs sont coupés pour rapprocher « comptable » et « comptabilité ».
create function public.recrut_words(p text) returns text[]
language sql immutable parallel safe set search_path = ''
as $$
  select coalesce(array_agg(distinct left(w, 6)), '{}')
  from regexp_split_to_table(public.recrut_norm(left(p, 200)), '[^a-z0-9+#]+') w
  where length(w) > 1 and w not in ('de','du','des','le','la','les','et','en','un','une','pour','aux','au','sur','charge','chargee')
$$;

-- Part des mots de la recherche présents dans le texte (0 à 1), en début de mot.
create function public.recrut_share(p_words text[], p_text text) returns numeric
language sql immutable parallel safe set search_path = ''
as $$
  select coalesce(avg(case when exists (
    select 1 from regexp_split_to_table(p_text, '[^a-z0-9+#]+') t where starts_with(t, w)
  ) then 1 else 0 end), 0) from unnest(p_words) w
$$;

create table public.public_cvs (
  id            uuid primary key default gen_random_uuid(),
  user_id       text not null default public.requesting_user_id() references public.profiles (id) on delete cascade,
  source_cv_id  uuid not null unique,
  full_name     text not null check (length(trim(full_name)) between 1 and 120),
  job_title     text not null check (length(trim(job_title)) between 1 and 160),
  city          text not null default '' check (length(city) <= 120),
  years         smallint not null default 0 check (years between 0 and 60),
  skills        text[] not null default '{}' check (cardinality(skills) <= 60),
  languages     text[] not null default '{}' check (cardinality(languages) <= 20),
  -- Contenu affiché, sans chemin de fichier privé.
  content       jsonb not null check (jsonb_typeof(content) = 'object' and length(content::text) <= 60000 and content::text not like '%avatarPath%'),
  template      text not null check (length(template) <= 80),
  accent_color  text not null check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  font_family   text not null check (length(font_family) <= 60),
  spacing       text not null check (spacing in ('compact', 'normal', 'spacious')),
  -- Petite photo recopiée : la photo d'origine reste dans le dossier privé.
  photo         text not null default '' check (photo = '' or (length(photo) <= 40000 and photo ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- On ne partage que ses propres CV ; supprimer le CV privé retire aussi la copie.
  foreign key (source_cv_id, user_id) references public.cvs (id, user_id) on delete cascade
);
create index public_cvs_user_idx on public.public_cvs (user_id);
create trigger public_cvs_updated_at before update on public.public_cvs for each row execute function public.set_updated_at();

create table public.conversations (
  id                 uuid primary key default gen_random_uuid(),
  seeker_id          text not null references public.profiles (id) on delete cascade,
  candidate_id       text not null references public.profiles (id) on delete cascade,
  public_cv_id       uuid references public.public_cvs (id) on delete set null,
  seeker_name        text not null,
  candidate_name     text not null,
  subject            text not null check (length(trim(subject)) between 1 and 160),
  last_body          text not null default '',
  last_sender        text,
  last_message_at    timestamptz not null default now(),
  seeker_read_at     timestamptz not null default now(),
  candidate_read_at  timestamptz not null default '-infinity',
  created_at         timestamptz not null default now(),
  unique (seeker_id, candidate_id),
  check (seeker_id <> candidate_id)
);
create index conversations_candidate_idx on public.conversations (candidate_id, last_message_at desc);
create index conversations_public_cv_idx on public.conversations (public_cv_id);

create table public.messages (
  id               bigint generated always as identity primary key,
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  sender_id        text not null,
  body             text not null check (length(trim(body)) between 1 and 2000),
  created_at       timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, id);
create index messages_sender_idx on public.messages (sender_id, created_at desc);

-- Blocages, à part des discussions : effacer une discussion ne lève pas un blocage.
create table public.chat_blocks (
  blocker_id  text not null references public.profiles (id) on delete cascade,
  blocked_id  text not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
create index chat_blocks_blocked_idx on public.chat_blocks (blocked_id);

create table public.chat_reports (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null,
  reporter_id      text not null,
  reported_id      text not null,
  reason           text not null check (length(trim(reason)) between 1 and 500),
  excerpt          jsonb not null,
  created_at       timestamptz not null default now(),
  unique (conversation_id, reporter_id)
);

-- ─── Accès ────────────────────────────────────────────────────────────────────
alter table public.public_cvs enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.chat_blocks enable row level security;
alter table public.chat_reports enable row level security;
revoke all on public.public_cvs, public.conversations, public.messages, public.chat_blocks, public.chat_reports from anon, authenticated;

grant select, insert, update, delete on public.public_cvs to authenticated;
create policy "CV partagés : les siens" on public.public_cvs for all to authenticated
  using (user_id = (select public.requesting_user_id())) with check (user_id = (select public.requesting_user_id()));

-- Effacer une discussion l'efface pour les deux ; un signalement garde sa copie.
grant select, delete on public.conversations to authenticated;
create policy "Discussions : lecture par les deux participants" on public.conversations for select to authenticated
  using ((select public.requesting_user_id()) in (seeker_id, candidate_id));
create policy "Discussions : suppression par un participant" on public.conversations for delete to authenticated
  using ((select public.requesting_user_id()) in (seeker_id, candidate_id));

grant select on public.messages to authenticated;
create policy "Messages : lecture par les deux participants" on public.messages for select to authenticated
  using (exists (select 1 from public.conversations c where c.id = conversation_id
                 and (select public.requesting_user_id()) in (c.seeker_id, c.candidate_id)));

-- On voit et on lève ses propres blocages ; la personne bloquée ne voit rien.
grant select, delete on public.chat_blocks to authenticated;
create policy "Blocages : les siens" on public.chat_blocks for select to authenticated using (blocker_id = (select public.requesting_user_id()));
create policy "Blocages : lever les siens" on public.chat_blocks for delete to authenticated using (blocker_id = (select public.requesting_user_id()));
-- chat_reports : aucun droit pour les membres.

-- ─── Fonctions ────────────────────────────────────────────────────────────────

create function public.recrut_blocked(a text, b text) returns boolean
language sql stable set search_path = ''
as $$ select exists (select 1 from public.chat_blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)) $$;

-- Recherche : 10 profils à la fois. Le métier est obligatoire ; ville, expérience, compétences et langues classent.
-- p_jobs : le métier demandé, puis des noms de métiers proches (comptés un peu moins).
create function public.recrut_search(
  p_jobs text[], p_city text default '', p_years integer default 0,
  p_skills text[] default '{}', p_languages text[] default '{}', p_offset integer default 0
) returns table (id uuid, user_id text, full_name text, job_title text, city text, years smallint, skills text[], languages text[],
  content jsonb, template text, accent_color text, font_family text, spacing text, photo text, updated_at timestamptz,
  score integer, same_city boolean, skills_found text[], total bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare me text := public.requesting_user_id();
begin
  if me is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  if cardinality(public.recrut_words(p_jobs[1])) = 0 then raise exception 'Indiquez un métier ou un service' using errcode = '22023'; end if;
  return query
  with cv as (
    select p.*, public.recrut_norm(p.job_title) as t,
      public.recrut_norm(array_to_string(p.skills, ' ') || ' ' || p.content::text) as everything
    from public.public_cvs p
    where p.user_id <> me and not public.recrut_blocked(me, p.user_id)
  ), jobs as (
    select j.n, public.recrut_words(j.job) as w from unnest(p_jobs[1:8]) with ordinality j(job, n) where cardinality(public.recrut_words(j.job)) > 0
  ), scored as (
    select cv.*,
      (select max(greatest(public.recrut_share(jobs.w, cv.t), 0.6 * public.recrut_share(jobs.w, cv.everything)) * case when jobs.n = 1 then 1 else 0.9 end) from jobs) as s_job,
      public.recrut_share(public.recrut_words(p_city), public.recrut_norm(cv.city)) = 1 and p_city <> '' as in_city,
      array(select s from unnest(p_skills[1:10]) s where cardinality(public.recrut_words(s)) > 0 and public.recrut_share(public.recrut_words(s), cv.everything) = 1) as found,
      (select count(*) from unnest(p_languages[1:5]) l where public.recrut_share(public.recrut_words(l), public.recrut_norm(array_to_string(cv.languages, ' '))) = 1) as langs
    from cv
  ), noted as (
    select s.*, round(100 * (
      50 * s.s_job
      + case when p_city <> '' then 20 * s.in_city::int else 0 end
      + case when p_years > 0 then 10 * least(1, s.years::numeric / p_years) else 0 end
      + case when cardinality(p_skills) > 0 then 15 * cardinality(s.found)::numeric / least(10, cardinality(p_skills)) else 0 end
      + case when cardinality(p_languages) > 0 then 5 * s.langs::numeric / least(5, cardinality(p_languages)) else 0 end
    ) / (50 + case when p_city <> '' then 20 else 0 end + case when p_years > 0 then 10 else 0 end
            + case when cardinality(p_skills) > 0 then 15 else 0 end + case when cardinality(p_languages) > 0 then 5 else 0 end))::integer as note
    from scored s where s.s_job >= 0.5
  )
  select n.id, n.user_id, n.full_name, n.job_title, n.city, n.years, n.skills, n.languages, n.content, n.template, n.accent_color,
    n.font_family, n.spacing, n.photo, n.updated_at, n.note, n.in_city, n.found, count(*) over ()
  from noted n order by n.note desc, n.updated_at desc, n.id limit 10 offset greatest(0, least(p_offset, 500));
end $$;

-- Envoi interne : vérifie le blocage et la cadence, puis met la discussion à jour.
create function public.recrut_send(p_conversation uuid, p_body text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare me text := public.requesting_user_id(); c public.conversations; new_id bigint;
begin
  select * into c from public.conversations where id = p_conversation and me in (seeker_id, candidate_id) for update;
  if c.id is null then raise exception 'Discussion introuvable' using errcode = '42501'; end if;
  if public.recrut_blocked(c.seeker_id, c.candidate_id) then raise exception 'Cette discussion est bloquée' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('recrut:' || me, 0));
  if (select count(*) from public.messages where sender_id = me and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'Trop de messages d''un coup. Patientez une minute.' using errcode = '54000'; end if;
  insert into public.messages (conversation_id, sender_id, body) values (c.id, me, trim(p_body)) returning id into new_id;
  update public.conversations set last_body = left(trim(p_body), 160), last_sender = me, last_message_at = now(),
    seeker_read_at = case when me = seeker_id then now() else seeker_read_at end,
    candidate_read_at = case when me = candidate_id then now() else candidate_read_at end where id = c.id;
  return new_id;
end $$;

-- Premier message : seulement vers une personne qui a partagé un CV, 15 nouvelles personnes par jour au plus.
create function public.recrut_start(p_public_cv uuid, p_subject text, p_body text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare me text := public.requesting_user_id(); my_name text; cv public.public_cvs; conv uuid;
begin
  select coalesce(nullif(trim(full_name), ''), 'Membre douzCv') into my_name from public.profiles where id = me;
  if my_name is null then raise exception 'Connexion requise' using errcode = '42501'; end if;
  select * into cv from public.public_cvs where id = p_public_cv;
  if cv.id is null or cv.user_id = me then raise exception 'Ce CV n''est plus partagé' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('recrut:' || me, 0));
  if public.recrut_blocked(me, cv.user_id) then
    raise exception 'Cette discussion est bloquée' using errcode = '42501'; end if;
  select id into conv from public.conversations where seeker_id = me and candidate_id = cv.user_id;
  if conv is null then
    if (select count(*) from public.conversations where seeker_id = me and created_at > now() - interval '1 day') >= 15 then
      raise exception 'Limite atteinte : 15 nouvelles personnes par jour.' using errcode = '54000'; end if;
    insert into public.conversations (seeker_id, candidate_id, public_cv_id, seeker_name, candidate_name, subject)
      values (me, cv.user_id, cv.id, left(my_name, 120), cv.full_name, trim(p_subject)) returning id into conv;
  end if;
  perform public.recrut_send(conv, p_body);
  return conv;
end $$;

create function public.recrut_read(p_conversation uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.conversations set
    seeker_read_at = case when seeker_id = public.requesting_user_id() then now() else seeker_read_at end,
    candidate_read_at = case when candidate_id = public.requesting_user_id() then now() else candidate_read_at end
  where id = p_conversation and public.requesting_user_id() in (seeker_id, candidate_id)
$$;

create function public.recrut_block(p_conversation uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into public.chat_blocks (blocker_id, blocked_id)
  select public.requesting_user_id(), case when seeker_id = public.requesting_user_id() then candidate_id else seeker_id end
  from public.conversations where id = p_conversation and public.requesting_user_id() in (seeker_id, candidate_id)
  on conflict do nothing
$$;

-- Signaler copie les 50 derniers messages pour l'Administration, et bloque la discussion.
create function public.recrut_report(p_conversation uuid, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
declare me text := public.requesting_user_id(); c public.conversations;
begin
  select * into c from public.conversations where id = p_conversation and me in (seeker_id, candidate_id);
  if c.id is null then raise exception 'Discussion introuvable' using errcode = '42501'; end if;
  insert into public.chat_reports (conversation_id, reporter_id, reported_id, reason, excerpt)
  select c.id, me, case when me = c.seeker_id then c.candidate_id else c.seeker_id end, trim(p_reason),
    coalesce((select jsonb_agg(m order by (m ->> 'id')::bigint) from (select to_jsonb(x) as m from public.messages x where x.conversation_id = c.id order by x.id desc limit 50) z), '[]')
  on conflict (conversation_id, reporter_id) do nothing;
  perform public.recrut_block(c.id);
end $$;

revoke all on function public.recrut_norm(text), public.recrut_words(text), public.recrut_share(text[], text), public.recrut_blocked(text, text),
  public.recrut_search(text[], text, integer, text[], text[], integer), public.recrut_send(uuid, text), public.recrut_start(uuid, text, text),
  public.recrut_read(uuid), public.recrut_block(uuid), public.recrut_report(uuid, text) from public, anon, authenticated;
grant execute on function public.recrut_search(text[], text, integer, text[], text[], integer), public.recrut_send(uuid, text), public.recrut_start(uuid, text, text),
  public.recrut_read(uuid), public.recrut_block(uuid), public.recrut_report(uuid, text) to authenticated;
