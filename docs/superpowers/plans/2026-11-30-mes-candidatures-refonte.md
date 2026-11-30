# Mes candidatures — Projet de refonte

> **Statut :** proposition à valider · aucun code écrit
> **Date :** 30 novembre 2026
> **Portée :** espace « Mes candidatures » de douzCv (`/candidatures`)
> **Compétences du projet appliquées :** `mobile-first-all-screens`, `site-redesign-pro`, `ultra-design`, `gemini-api-integration`, `lettre-motivation-cv` (dépôt) · `supabase`, `ui-ux-pro-max`, `review-security` (poste local)

---

## 1. En une minute

Quand un candidat a un **CV complet**, l'espace « Mes candidatures » devient son **poste de commande de recherche d'emploi** :

1. Les offres d'emploi camerounaises sont **collectées automatiquement** sur plusieurs sites, avec leur **vraie date de publication**.
2. Le candidat les voit dans un **tableau**, filtré sur **les dernières 24 h, 7 jours ou 21 jours**, et trié par **pertinence par rapport à son CV**.
3. Pour chaque offre, le tableau indique **comment postuler** : e-mail du recruteur, WhatsApp, ou lien du site.
4. En un clic sur **« Postuler »**, l'IA rédige le message, le candidat le **relit et le modifie**, puis l'envoie **avec son CV en PDF** (et, en option, sa lettre de motivation) directement dans la boîte du recruteur.
5. La candidature passe automatiquement dans le **suivi** (« Envoyée »), avec un rappel de relance.

Le CV et les candidatures **restent dans le navigateur** (localStorage, comme aujourd'hui). Seul le **catalogue d'offres**, qui est public, est stocké côté serveur.

---

## 2. Ce qui existe aujourd'hui

| Élément | État actuel | Limite constatée |
|---|---|---|
| Verrou « CV complet » | `CandidatureLock.jsx` + `cvCompletenessController.js` (8 critères) | Bon point de départ, à garder |
| Collecte d'offres | `server/models/jobOffer.model.js` : JobInfoCamer (HTML) + Remotive (API, télétravail) | **Les dates JobInfoCamer sont inventées** : la 1ʳᵉ offre de la page = « il y a 1 j », la 2ᵉ = « 2 j », etc. Les filtres 24 h / 7 j / 21 j seraient faux. |
| Moment de la collecte | Scraping **en direct** à chaque recherche (timeout 7,5 s, cache mémoire 10 min) | Lent, fragile, et perdu à chaque redémarrage serverless |
| Filtre de période | 30 jours par défaut | Pas de 24 h / 7 j / 21 j |
| Tableau | `JobSpreadsheet.jsx` : tri, filtre, export/import CSV, « Suivre », « Évaluer IA » | Pas de pertinence CV, pas de contact, pas d'action « Postuler » |
| Suivi | Kanban 5 colonnes (`Applications.jsx`), analyse Gemini CV ↔ offre | Pas d'envoi, pas de relance |
| Script Python | `scripts/scrape_jobs.py` (CSV/JSON à importer à la main) | Manuel |
| Lettre de motivation | `CoverLetter.jsx` + `coverLetterController.js` | Non reliée à une offre précise |
| PDF du CV | `pdfExportController.js` (`html2pdf.js`) | Télécharge le fichier (`saveAs`) ; ne renvoie pas le PDF pour le joindre à un e-mail |
| Données utilisateur | Zustand + `localStorage` (`douzcv_embedded_storage`) | À garder : c'est un argument de confidentialité |

---

## 3. Parcours utilisateur cible

```
Choisir un modèle ──► Remplir le CV ──► CV complet ✔ (déverrouille)
                                              │
                                              ▼
                     ┌──────────── MES CANDIDATURES ────────────┐
                     │  Période : [24 h] [7 j] [21 j]           │
                     │  Recherche · Ville · « Pour moi » ✔      │
                     │                                          │
                     │  Tableau des offres (tri : pertinence)   │
                     │  ★92  Comptable · Total · Douala · 3 h   │
                     │       ✉ e-mail  ·  [Postuler]           │
                     │  ★78  Assistant RH · … · 2 j             │
                     │       WhatsApp  ·  [Postuler]           │
                     └──────────────────┬───────────────────────┘
                                        │ « Postuler »
                                        ▼
                     ┌──── DOSSIER DE CANDIDATURE (tiroir) ─────┐
                     │ 1. Destinataire  (e-mail / WhatsApp)     │
                     │ 2. Message       (rédigé par l'IA,       │
                     │                   modifiable)            │
                     │ 3. Pièces jointes  CV.pdf ✔  Lettre ☐    │
                     │ 4. Relire puis [Envoyer]                 │
                     └──────────────────┬───────────────────────┘
                                        ▼
                     Suivi : « Envoyée » · relance proposée à J+7
```

**Règle d'or :** rien ne part sans que le candidat ait **relu et cliqué sur « Envoyer »**. Pas d'envoi en masse sans relecture (voir § 7.4).

---

## 4. Brainstorming des fonctionnalités

Priorités : **Indispensable** (version 1), **Important** (version 1.1), **Bonus** (plus tard).

| # | Fonctionnalité | Priorité | Notes |
|---|---|---|---|
| F1 | Collecte planifiée multi-sources avec **vraie date de publication** | Indispensable | Remplace le scraping en direct (§ 5 et § 6) |
| F2 | Filtres **24 h / 7 j / 21 j** avec le nombre d'offres sur chaque bouton | Indispensable | 21 j devient le maximum ; les offres plus anciennes sont archivées |
| F3 | **Extraction des contacts** de chaque offre : e-mail, WhatsApp/téléphone, lien de candidature, **date limite** | Indispensable | Expressions régulières + IA en secours (§ 6.4) |
| F4 | **Score de pertinence** offre ↔ CV et filtre « Pour moi » | Indispensable | Calcul instantané dans le navigateur, le CV ne part pas (§ 6.5) |
| F5 | **Tableau redesigné** (bureau) + fiches (mobile) | Indispensable | Colonnes et maquette au § 9 |
| F6 | **Postuler par e-mail** avec CV PDF joint, message rédigé par l'IA et relu | Indispensable | Cœur du projet (§ 7) |
| F7 | **Postuler par WhatsApp** quand l'offre ne donne qu'un numéro | Indispensable | Lien `wa.me` + partage du PDF sur mobile (§ 7.5) |
| F8 | Passage automatique dans le **suivi** + historique des envois | Indispensable | Statut « Envoyée », date, canal, pièces jointes |
| F9 | **Lettre de motivation** générée pour l'offre et jointe | Important | Réutilise `CoverLetter` / `coverLetterController` |
| F10 | **Rappel de relance** (J+7) avec message de relance pré-rédigé | Important | Notification dans l'app |
| F11 | Badge **« Date limite proche »** et tri par date limite | Important | Dépend de F3 |
| F12 | **Dédoublonnage** d'une même offre vue sur plusieurs sites | Important | Empreinte titre + entreprise + ville |
| F13 | **Alertes** : « 5 nouvelles offres pour toi depuis hier » | Bonus | Dans l'app d'abord ; e-mail plus tard |
| F14 | **Statistiques** : envois, réponses, entretiens | Bonus | Calculées en local |
| F15 | Postuler à **plusieurs offres** à la suite (une relecture par offre) | Bonus | Avec plafond quotidien |

---

## 5. Sources d'offres d'emploi

Vérifications faites le 30 novembre 2026 (fichier `robots.txt` et flux RSS de chaque site).

| Source | Moyen d'accès | Dates fiables ? | Ce que dit le site (`robots.txt`) | Recommandation |
|---|---|---|---|---|
| **CameroonDesks** | Flux RSS Blogger `…/feeds/posts/default?alt=rss` | **Oui** (dates réelles, à jour) | Exploration autorisée sauf pages de recherche | **Source n° 1.** Le flux mélange emplois, concours et bourses : filtrer par mots-clés / libellés |
| **JobInfoCamer** | Page HTML (déjà utilisée) | À extraire de la **page détail** de chaque offre | Aucune interdiction | **Garder**, mais lire la date sur la page de l'offre au lieu de l'inventer |
| **Emploi.cm** | Flux RSS `…/rss.xml` | Oui | Non vérifié (accès refusé à l'outil) | **À vérifier** : le flux semble peu à jour (dernière offre du 24 octobre). Contacter le site pour un partenariat |
| **MinaJobs** | Site → redirige vers `cm.minajobs.net` | À vérifier | Exploration autorisée | **À tester** sur `cm.minajobs.net` |
| **Njorku**, **Kerawa** | — | — | Non vérifié (connexion coupée) | **À tester** plus tard |
| **Optioncarriere / Careerjet** | API partenaire Careerjet (clé « affid ») | Oui (API) | **Interdit** l'accès automatique aux pages d'offres | **Pas de scraping.** Seulement via l'**API officielle** si le partenariat est accepté |
| **Jooble** | API REST (clé gratuite sur formulaire) | Oui | — | **Option** : couverture du Cameroun et quotas à confirmer avec Jooble |
| **Remotive** | API publique (déjà utilisée) | Oui | — | **Garder** pour le télétravail international |
| **LinkedIn, Indeed** | — | — | Conditions d'utilisation interdisant le scraping | **Lien externe uniquement** (déjà dans « Sources camerounaises ») |
| **FNE** (fnecm.org) | À étudier | — | — | Source officielle à explorer |

**Règles de collecte (non négociables) :**
- Respecter `robots.txt` et les conditions d'utilisation de chaque site ; **flux RSS et API officielles en priorité**.
- Robot identifiable (`User-Agent: douzCvBot/1.0 (+lien contact)`), **une requête toutes les 2 s maximum par site**, cache.
- Ne stocker que les données de l'**annonce publique** (titre, entreprise, ville, dates, contact affiché, lien), **toujours renvoyer vers la source**.
- Désactiver une source automatiquement si elle échoue 3 fois de suite ; le tableau affiche « source momentanément indisponible ».

---

## 6. Architecture technique

### 6.1 Vue d'ensemble

```
         (toutes les heures)
GitHub Actions ──► Robot de collecte (Node.js) ──────────────┐
  cron               · lit flux RSS / API / HTML            │ écrit
                     · normalise, dédoublonne               ▼
                     · extrait contacts + date limite   Supabase (Postgres)
                     · (IA Gemini si annonce ambiguë)   table job_offers
                                                            │ lit
Navigateur (douzCv)                                         │
  ├─ GET /api/jobs?period=24h|7d|21d&q=&city=  ◄────────────┘  (Vercel)
  ├─ Score de pertinence CV ↔ offre  (local, instantané)
  ├─ PDF du CV + lettre (html2pdf, local)
  ├─ Envoi e-mail : API Gmail avec le compte du candidat (OAuth)
  └─ WhatsApp : lien wa.me / partage natif du PDF (mobile)

localStorage : CV, candidatures, historique d'envois (inchangé)
```

### 6.2 Collecte planifiée

| Besoin | Technologie proposée | Pourquoi |
|---|---|---|
| Lancer la collecte toutes les heures | **GitHub Actions** (`schedule: cron`) | Gratuit ; les tâches planifiées Vercel du plan gratuit (Hobby) ne tournent **qu'une fois par jour** |
| Lire les flux RSS | **fast-xml-parser** | Léger, sans dépendance native |
| Lire les pages HTML | **cheerio** (remplace les expressions régulières actuelles) | Plus robuste quand le site change ; compatible serverless |
| Pas de navigateur automatisé | Pas de Puppeteer / Playwright | Lourd ; règle déjà fixée dans le plan du 2 novembre |
| Code partagé | Extraire `jobOffer.model.js` en modules `sources/*.js` (un fichier par site) | Ajouter un site = ajouter un fichier |

Alternative sans nouveau service : le robot écrit un fichier `jobs.json` dans **Vercel Blob**. Plus simple, mais sans requêtes ni filtres côté serveur.

### 6.3 Stockage des offres : Supabase

Le catalogue d'offres est **public et partagé** entre tous les utilisateurs ; il doit vivre côté serveur. Les données personnelles restent dans le navigateur.

```sql
create table public.job_offers (
  id            text primary key,          -- empreinte stable
  source        text not null,             -- 'cameroondesks', 'jobinfocamer'…
  source_url    text not null unique,
  title         text not null,
  company       text,
  city          text,
  contract_type text,
  description   text,
  published_at  timestamptz not null,      -- VRAIE date de publication
  deadline      date,                      -- date limite si trouvée
  apply_email   text,
  apply_phone   text,                      -- format +237…
  apply_whatsapp boolean default false,
  apply_url     text,
  fingerprint   text not null,             -- titre+entreprise+ville normalisés
  collected_at  timestamptz default now()
);
create index on public.job_offers (published_at desc);
alter table public.job_offers enable row level security;
create policy "lecture publique des offres" on public.job_offers
  for select to anon, authenticated using (true);
-- Aucune politique d'écriture : seul le robot écrit, avec la clé secrète côté serveur.
```

Points de sécurité (compétence `supabase`) : RLS activée, **clé `service_role` uniquement dans le robot** (secret GitHub), jamais dans le frontend ; offres de plus de 30 jours supprimées chaque nuit.

### 6.4 Extraction des contacts et de la date limite

1. **Expressions régulières** sur le texte de l'annonce :
   - e-mail : `[\w.+-]+@[\w-]+\.[\w.-]+` (en écartant les adresses de la plateforme source) ;
   - téléphone camerounais : `(\+?237)?\s?6\d{2}[\s.]?\d{2}[\s.]?\d{2}[\s.]?\d{2}` ; « WhatsApp » à proximité → canal WhatsApp ;
   - date limite : « date limite », « avant le », « au plus tard le » suivis d'une date.
2. **IA Gemini en secours** (annonces ambiguës uniquement) : sortie JSON structurée `{ email, phone, whatsapp, deadline, applyUrl }`, via le proxy serveur existant (`server/models/gemini.model.js`, clé `GEMINI_API_KEY` côté serveur, compétence `gemini-api-integration`). Plafond : quelques dizaines d'appels par collecte (palier gratuit).
3. Chaque offre reçoit un **canal de candidature** : `email` › `whatsapp` › `site`.

### 6.5 Pertinence offre ↔ CV (sans envoyer le CV)

- **Score instantané dans le navigateur** (0–100) : correspondance des compétences, du titre professionnel et des intitulés d'expérience avec le titre et la description de l'offre (mots normalisés sans accents, pondérés), + bonus ville.
- Bouton **« Analyse détaillée »** = l'analyse Gemini existante (`analyzeJobMatch`), lancée **seulement à la demande** : c'est le seul moment où des données du CV quittent le navigateur, et l'utilisateur le sait.
- Option plus tard : embeddings (`text-embedding` Gemini + `pgvector` Supabase) pour une pertinence sémantique ; inutile en version 1.

### 6.6 API

| Route | Rôle |
|---|---|
| `GET /api/jobs?period=24h\|7d\|21d&q=&city=&page=` | Lit Supabase (rapide), renvoie aussi le **nombre d'offres par période** pour les boutons |
| `POST /api/gemini` | Existant (rédaction du message, analyse, extraction) |
| *(option C du § 7)* `POST /api/applications/send` | Envoi via un service d'e-mails transactionnels |

---

## 7. Envoi des candidatures par e-mail

### 7.1 Les options

| Option | Comment ça marche | Pièce jointe CV | Avantages | Inconvénients |
|---|---|---|---|---|
| **A. `mailto:` + téléchargement** | Ouvre l'appli e-mail du téléphone avec destinataire, objet et message pré-remplis | **Non** (impossible via `mailto:`) : le CV est téléchargé, l'utilisateur le joint | Zéro serveur, zéro autorisation | Une étape manuelle |
| **B. API Gmail au nom du candidat** *(recommandé)* | Le candidat connecte son Gmail (OAuth Google) ; l'app envoie **depuis son adresse** | **Oui**, automatiquement | Le recruteur reçoit un vrai mail du candidat, les réponses arrivent dans **sa** boîte, bonne délivrabilité | Vérification Google de l'application requise (§ 7.3) ; Gmail seulement (Outlook = Microsoft Graph, même principe) |
| **C. Service transactionnel** (Brevo, Resend) | Le serveur douzCv envoie « de la part de » avec `Reply-To` = adresse du candidat | **Oui** | Fonctionne pour toutes les adresses | Envoyé depuis un domaine douzCv : risque spam, réputation du domaine, plafonds (Brevo gratuit : 300 e-mails/jour), responsabilité juridique, anti-abus à construire |

**Recommandation :** **B (Gmail) en principal, A en secours** pour ceux qui ne veulent pas connecter leur boîte. C seulement si beaucoup d'utilisateurs n'ont pas Gmail.

### 7.2 Fonctionnement de l'option B

1. Bouton « Connecter mon Gmail » → **Google Identity Services** (modèle *token*) demande **uniquement** l'autorisation `gmail.send` (envoyer, sans lire la boîte).
2. Le jeton d'accès reste **en mémoire dans le navigateur** (valable environ 1 h, jamais stocké sur nos serveurs).
3. Le PDF du CV est généré localement : `pdfExportController.js` est adapté pour **renvoyer le fichier** (Blob) au lieu de le télécharger.
4. L'app construit un e-mail **MIME multipart** (texte + `CV_Nom_Prenom.pdf` + éventuellement `Lettre_Nom_Prenom.pdf`), encodé en base64url, puis appelle `POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send` **directement depuis le navigateur**.
5. Succès → la candidature passe en « Envoyée » (date, canal, pièces jointes, identifiant du message).

### 7.3 Démarches Google

- `gmail.send` est classée **sensible** (pas restreinte) : il faut une **vérification de l'application** (écran de consentement, politique de confidentialité, vidéo de démonstration), **sans audit de sécurité payant**.
- Avant la vérification, l'application fonctionne en mode « test » pour **100 utilisateurs maximum**, ajoutés à la main : suffisant pour un pilote.

### 7.4 Rédaction du message par l'IA

- Basée sur la compétence `lettre-motivation-cv` : **aucune invention** (uniquement les faits du CV), ton adapté au modèle de CV choisi, pas de markdown.
- Format **e-mail** : objet `Candidature – {poste} – {Prénom Nom}`, 120 à 180 mots, formule d'appel, 2 paragraphes, mention des pièces jointes, signature avec téléphone.
- Boutons rapides : « Plus court », « Plus formel », « Aligner sur l'offre ».
- **Relecture obligatoire** avant l'envoi. Postuler à plusieurs offres d'affilée = une relecture par offre et **plafond de 20 envois par jour** (protège le compte du candidat et sa réputation auprès des recruteurs).

### 7.5 WhatsApp

- Lien `https://wa.me/237XXXXXXXXX?text=<message encodé>` : ouvre la conversation avec le message pré-rempli.
- Un lien WhatsApp **ne peut pas joindre de fichier**. Donc :
  - **sur mobile** : bouton « Partager mon CV » qui utilise le **partage natif** du téléphone (`navigator.share` avec fichiers) pour envoyer le PDF dans WhatsApp en un geste ;
  - **sur ordinateur** : le CV est téléchargé et l'app indique « joins le fichier dans la conversation ».
- Dans le tableau : icône WhatsApp + numéro, et le statut passe à « Envoyée (WhatsApp) » après confirmation de l'utilisateur.

### 7.6 Lettre de motivation (optionnelle)

Case « Joindre une lettre de motivation » dans le tiroir : génère la lettre pour **cette offre** (poste, entreprise, annonce) avec `coverLetterController`, aperçu, puis PDF joint au même e-mail.

---

## 8. Données personnelles, légalité, sécurité

- **Loi camerounaise n° 2024/017** sur la protection des données personnelles, **en vigueur depuis le 23 juin 2026** : informer clairement l'utilisateur (ce qui est envoyé, à qui, pourquoi), recueillir son consentement avant de connecter Gmail, ne collecter que le nécessaire. Le décret d'application n'était pas encore confirmé à ce jour : à revérifier avant la mise en ligne.
- **Architecture « données chez l'utilisateur »** conservée : CV, candidatures et historique dans `localStorage` ; aucun CV stocké sur nos serveurs ; le jeton Gmail n'est jamais transmis à notre serveur.
- Offres : uniquement des données d'**annonces publiques**, avec lien vers la source ; contacts recruteurs non réutilisés à d'autres fins.
- Sécurité : clés secrètes (Supabase, Gemini) **uniquement côté serveur / GitHub Actions** ; limitation de débit sur toute route qui envoie ou appelle l'IA ; passage de la revue `review-security` avant la mise en ligne.
- Page « Confidentialité » à ajouter (exigée aussi par Google pour la vérification).

---

## 9. Design (thème « Tableau de mission »)

Appliqué avec `mobile-first-all-screens`, `site-redesign-pro` et `ultra-design` : un seul accent (jaune `#FFE14D`), encre `#0B1320`, papier `#FFFDF8`, titres Anton, données en JetBrains Mono, zones tactiles ≥ 44 px, `prefers-reduced-motion` respecté.

### 9.1 Bureau (≥ 1024 px)

```
MES CANDIDATURES                         CV utilisé : Awa Test [Changer]
Période  [ 24 h · 12 ] [ 7 j · 58 ] [ 21 j · 143 ]   [✔ Pour moi]
[🔍 Poste, compétence…]  [Ville ▾]  [Source ▾]        Offres | Suivi (4)
┌────┬──────────────────────────┬───────────┬─────────┬──────────┬──────────┬────────────┐
│ ★  │ Poste                    │ Entreprise│ Ville   │ Publiée  │ Limite   │ Postuler   │
├────┼──────────────────────────┼───────────┼─────────┼──────────┼──────────┼────────────┤
│ 92 │ Comptable confirmé ↗     │ Total     │ Douala  │ il y a 3h│ 12 déc.  │ ✉ [Postuler]│
│ 78 │ Assistant RH ↗           │ OMS       │ Yaoundé │ 2 j      │ —        │ WA [Postuler]│
│ 41 │ Stagiaire audit ↗        │ …         │ Douala  │ 6 j      │ ⚠ 2 j    │ ↗ [Voir]   │
└────┴──────────────────────────┴───────────┴─────────┴──────────┴──────────┴────────────┘
```

- Score en **pastille** (jaune si ≥ 70), colonne « Postuler » = **canal** (✉ e-mail, WhatsApp, ↗ site) + bouton.
- Ligne déjà envoyée : tampon « ENVOYÉE » et date.

### 9.2 Mobile (< 640 px)

- Filtres de période en **3 grandes pastilles** en haut, collées à l'écran pendant le défilement.
- Une **fiche par offre** (déjà amorcée dans la refonte mobile) : score, poste, entreprise · ville · « il y a 3 h », icône du canal, bouton **« Postuler »** pleine largeur.
- Le dossier de candidature s'ouvre en **feuille plein écran** depuis le bas, avec 4 étapes et le bouton « Envoyer » toujours visible au-dessus du clavier.

### 9.3 États à soigner

Chargement (squelettes), aucune offre sur la période (« Élargis à 7 jours »), source indisponible, Gmail non connecté, envoi en cours, envoi réussi, envoi refusé (jeton expiré → reconnecter), plafond quotidien atteint.

---

## 10. Plan de mise en œuvre

| Phase | Contenu | Livrable vérifiable |
|---|---|---|
| **0. Décisions** | Valider les questions du § 13 | Ce document validé |
| **1. Données fiables** | Projet Supabase + table `job_offers` ; robot de collecte (CameroonDesks RSS, JobInfoCamer avec vraie date, Remotive) ; GitHub Actions toutes les heures ; extraction contacts / date limite ; `GET /api/jobs` sur la base | Le tableau affiche des offres datées correctement ; les filtres 24 h / 7 j / 21 j sont justes |
| **2. Tableau redesigné** | Nouveau `JobSpreadsheet` (bureau + mobile), filtres de période avec compteurs, score de pertinence local, filtre « Pour moi », colonne canal | Parcours vérifié à 375, 768 et 1280 px |
| **3. Postuler** | Tiroir « Dossier de candidature » ; PDF du CV en Blob ; rédaction IA du message ; option A (`mailto:`) ; option B (Gmail OAuth `gmail.send`) ; WhatsApp + partage natif | Envoi réel testé vers une adresse de test, avec PDF joint |
| **4. Suivi** | Statut auto « Envoyée », historique, relance J+7, lettre de motivation jointe (option) | Candidature visible dans le suivi après envoi |
| **5. Mise en ligne** | Page confidentialité, vérification Google, revue sécurité, plafonds, nouvelles sources (Emploi.cm, MinaJobs, Jooble si accord) | Application vérifiée par Google ; revue sécurité sans point bloquant |

---

## 11. Récapitulatif des technologies

| Besoin | Technologie | Coût |
|---|---|---|
| Collecte planifiée | GitHub Actions (cron) | Gratuit |
| Lecture RSS / HTML | fast-xml-parser, cheerio | Gratuit (open source) |
| Base des offres | Supabase (Postgres + RLS) | Palier gratuit |
| API | Express existant + fonctions Vercel (`api/`) | Existant |
| IA (message, lettre, extraction, analyse) | Gemini via le proxy serveur existant | Palier gratuit |
| PDF CV / lettre | html2pdf.js (existant), adapté pour renvoyer un Blob | Existant |
| Envoi e-mail | API Gmail (`gmail.send`) + Google Identity Services ; `mailto:` en secours ; *option* Brevo/Resend | Gratuit (Gmail) |
| Outlook (plus tard) | Microsoft Graph `Mail.Send` | Gratuit |
| WhatsApp | Liens `wa.me` + Web Share API (fichiers) | Gratuit |
| Interface | React 19 + Zustand existants, thème mission, `mobile-polish.css` | Existant |
| Données utilisateur | localStorage (inchangé) | — |

Nouvelles dépendances : `fast-xml-parser`, `cheerio` (robot) et `@supabase/supabase-js` (serveur). Côté navigateur, uniquement le script Google Identity Services.

---

## 12. Risques et limites

| Risque | Impact | Parade |
|---|---|---|
| Un site change sa mise en page | Source vide | Un module par source, alerte quand une source renvoie 0 offre, désactivation automatique |
| Un site refuse l'accès automatique | Moins d'offres | Priorité aux flux RSS / API ; demande de partenariat ; respect strict de `robots.txt` |
| Peu d'offres avec e-mail | Moins d'envois directs | Canal WhatsApp et lien site ; « Postuler sur le site » reste suivi |
| Vérification Google longue | Gmail limité à 100 testeurs | Option A (`mailto:`) disponible dès le départ |
| Envois en masse perçus comme spam | Réputation du candidat | Relecture obligatoire, plafond quotidien, pas d'envoi automatique sans clic |
| Palier gratuit Gemini dépassé | Rédaction IA indisponible | Modèle de message sans IA en secours ; extraction IA seulement si nécessaire |
| Évolution réglementaire (loi 2024/017) | Mise en conformité | Données personnelles locales, consentement explicite, page confidentialité |

---

## 13. Questions à valider avant de coder

1. **Supabase** pour le catalogue d'offres : d'accord ? (Alternative plus simple mais moins souple : fichier JSON dans Vercel Blob.)
2. **Envoi e-mail** : on part sur **Gmail (option B) + `mailto:` en secours** ? Faut-il prévoir Outlook dès la version 1 ?
3. **Fréquence de collecte** : toutes les heures (proposé) ou toutes les 3 heures ?
4. **Plafond d'envois** : 20 par jour et par candidat, ça te convient ?
5. **Sources** : je commence par CameroonDesks + JobInfoCamer + Remotive, puis Emploi.cm / MinaJobs après vérification. On contacte Careerjet / Jooble pour une clé API ?
6. **Nom de domaine** de production (nécessaire pour la vérification Google et la page confidentialité) ?

---

## Sources

- Sites d'emploi au Cameroun : [CameroonDesks — 30 sites fiables (2026)](https://www.cameroondesks.com/2026/04/sites-fiables-postuler-emploi-bourse-ong-cameroun-aug.html), [infospratiques.cm — Offres d'emploi au Cameroun](https://infospratiques.cm/offres-emploi-cameroun/), [Africarrières — Chercher un emploi](https://africarrieres.com/cameroun/fr/guide/pratique/chercher-emploi)
- `robots.txt` et flux RSS vérifiés le 30/11/2026 : cameroondesks.com, jobinfocamer.com, minajobs.net, optioncarriere.cm, emploi.cm/rss.xml
- API Jooble : [documentation REST](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation), [demande de clé](https://in.jooble.org/api/about)
- API Careerjet : [client officiel](https://github.com/careerjet/careerjet-api-client-python), [PyPI](https://pypi.org/project/careerjet-api)
- Gmail : [niveaux d'autorisation (`gmail.send` = sensible)](https://developers.google.com/workspace/gmail/api/auth/scopes), [FAQ vérification Google](https://support.google.com/cloud/answer/13463817)
- E-mails transactionnels : [Brevo vs Resend](https://www.brevo.com/fr/resend/), [comparatif des paliers gratuits](https://freetier.co/compare/brevo-vs-resend)
- Tâches planifiées Vercel : [limites et tarifs](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- Loi 2024/017 : [entrée en vigueur le 23 juin 2026](https://droitmediasfinance.com/index.php/actualites/droit-tech-fintech/1297-cameroun-la-loi-sur-la-protection-des-donnees-a-caractere-personnel-entre-en-vigueur-ce-23-juin-2026), [DLA Piper — Cameroun](https://www.dlapiperdataprotection.com/index.html?c=CM&t=law), [CIO Mag](https://cio-mag.com/protection-des-donnees-au-cameroun-la-course-contre-la-montre-avant-juin-2026/)
