-- Mes CV : distinction brouillon (éditeur) / CV enregistrés, et historique d'e-mails envoyés via Gmail.
-- Conception : docs/superpowers/specs/2026-12-01-mes-cv-parametres-emails-design.md

-- ─── CV : brouillon ou enregistré ─────────────────────────────────────────────
alter table public.cvs add column kind text not null default 'draft'
  check (kind in ('draft', 'saved'));

-- Comptes existants : le CV choisi pour les candidatures devient un CV enregistré (Mes CV).
update public.cvs
  set kind = 'saved', title = coalesce(nullif(trim(title), ''), 'Mon CV')
  where is_application_cv;

-- Plusieurs brouillons pour un même compte (cas anormal) : on garde le plus ancien.
update public.cvs c set kind = 'saved'
  where kind = 'draft' and exists (
    select 1 from public.cvs o
    where o.user_id = c.user_id and o.kind = 'draft' and o.created_at < c.created_at
  );

-- Un seul brouillon par compte ; le CV des candidatures est forcément un CV enregistré.
create unique index cvs_one_draft_per_user on public.cvs (user_id) where kind = 'draft';
alter table public.cvs add constraint cvs_application_cv_is_saved
  check (not is_application_cv or kind = 'saved');
create index cvs_user_id_kind_idx on public.cvs (user_id, kind);

-- ─── E-mails : sans candidature possible, CV joint et pièces jointes ──────────
alter table public.application_emails alter column application_id drop not null;
alter table public.application_emails add column cv_id uuid;
alter table public.application_emails add constraint application_emails_cv_fk
  foreign key (cv_id, user_id) references public.cvs (id, user_id) on delete set null (cv_id);
alter table public.application_emails add column attachments jsonb not null default '[]'::jsonb
  check (jsonb_typeof(attachments) = 'array');
create index application_emails_cv_id_user_id_idx on public.application_emails (cv_id, user_id);

drop policy "Email : création par son propriétaire" on public.application_emails;
create policy "Email : création par son propriétaire" on public.application_emails
  for insert to authenticated with check (
    user_id = (select public.requesting_user_id())
    and (
      application_id is null
      or exists (select 1 from public.applications a
                 where a.id = application_id and a.user_id = (select public.requesting_user_id()))
    )
  );
