# ⚡ douzCv • Le Générateur de CV d'Élite Propulsé par l'IA

<div align="center">
  <img src="douzcv-react/public/douzcv-logo.svg" alt="douzCv Logo" width="100" height="100" />
  <h3>Ingénierie de Candidatures & Optimisation ATS 100% Locale</h3>
  <p>Concevez des CVs stratégiques de niveau mondial conçus pour dominer les filtres recruteurs et décrocher des entretiens.</p>
</div>

---

## ✨ Fonctionnalités Principales

- 🚀 **Scrollytelling Cinématique 240 Images** : Expérience d'accueil fluide synchronisée avec la progression du défilement (60/120 fps LERP).
- 🎯 **Simulateur de Score ATS en Temps Réel** : Diagnostic instantané de la lisibilité de votre CV par les robots recruteurs.
- 🧠 **Assistant Rédactionnel IA Gemini** : Formulation automatique des compétences et expériences selon la méthodologie STAR et des verbes d'action.
- 📄 **12 Modèles Stratégiques Rigides A4** : Structure de grille chirurgicale sans rupture ni coupure de page intempestive lors de l'export PDF.
- 🔒 **Confidentialité Totale (100% Client-Side)** : Vos données restent exclusivement sur votre appareil grâce à LocalStorage.
- 📱 **Interface Responsive & Bento Grid 2.0** : Conçue pour une fluidité absolue sur mobile, tablette et écran desktop.

---

## 🛠️ Stack Technique

- **Frontend & Framework** : React 18, Vite, Vanilla HTML5 & CSS3
- **Gestion d'État & Persistance** : Zustand, LocalStorage
- **Intelligence Artificielle** : Google Gemini 2.5 Flash API
- **Animations & Graphisme** : HTML5 Canvas (Scrollytelling LERP), Lucide Icons, SVG Vectoriel pur
- **Export Documentaire** : Moteur d'impression rigide et export vectoriel PDF A4

---

## 🚀 Démarrage Rapide

### Prérequis
- [Node.js](https://nodejs.org/) (version 18 ou supérieure recommandée)
- npm ou pnpm / yarn

### Installation et Lancement

1. **Cloner le dépôt :**
   ```bash
   git clone https://github.com/votre-pseudo/douzcv.git
   cd douzcv
   ```

2. **Installer les dépendances (backend à la racine, frontend dans `douzcv-react/`) :**
   ```bash
   npm install
   cd douzcv-react && npm install
   ```

3. **Lancer le serveur de développement :**
   ```bash
   npm run dev
   ```
   Vite sert le frontend **et** l'API (`/api/gemini`, `/api/jobs`, `/api/health`).
   Définir `GEMINI_API_KEY` dans le `.env` **à la racine** (jamais avec un préfixe `VITE_` : ces variables sont copiées dans le code envoyé au navigateur).
   Sur Vercel : Settings → Environment Variables → `GEMINI_API_KEY`, puis Redeploy.

   Pour lancer uniquement l'API Node en production : `npm start` (port `3001` par défaut).

4. **Accéder à l'application :**
   Ouvrez votre navigateur sur [http://localhost:5173](http://localhost:5173).

---

## 📁 Structure du Projet (MVC)

```text
generateur_cv/
├── server/                    # Backend Express
│   ├── config/env.js          # Chargement des variables d'environnement
│   ├── models/                # Accès aux données : Gemini, scraping des offres
│   ├── controllers/           # Handlers HTTP (communs à Express et Vercel)
│   ├── routes/api.routes.js   # Déclaration des routes /api
│   ├── app.js                 # Application API (réutilisée par Vite en dev)
│   └── index.js               # Serveur Node autonome (npm start)
├── api/                       # Fonctions serverless Vercel → server/controllers
├── douzcv-react/              # Frontend React (Vite)
│   ├── public/                # Assets statiques
│   │   ├── images/, images2/  # Images du scrollytelling et de la connexion
│   │   ├── templates/         # Aperçus des modèles de CV
│   │   └── page_accueil/      # Landing page statique
│   └── src/
│       ├── models/            # État (store Zustand) et données statiques
│       ├── controllers/       # Logique métier : IA, import/export, candidatures
│       ├── views/             # App, pages, composants, modèles de CV, styles
│       └── main.jsx           # Point d'entrée
├── scripts/                   # Outils autonomes (scraper Python)
└── README.md
```

---

## 📄 Licence & Droits

Projet développé avec passion par **Leon Atangana**. Tous droits réservés.
