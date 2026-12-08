# Outils installés pour Claude Code

État au 8 décembre 2026, sur Windows 11. Tous les outils sont installés **pour l'utilisateur**, donc disponibles dans tous les projets. Aucun fichier de l'app douzCv n'a été modifié.

| Outil | Rôle en une phrase | Version | État |
|---|---|---|---|
| agent-skills | Méthodes d'ingénieur expérimenté (spec, plan, tests, revue) | plugin | ✅ |
| frontend-design | Interfaces soignées et originales | plugin | ✅ |
| playwright | Claude pilote un vrai navigateur | MCP 0.0.86 | ✅ |
| ponytail | La solution la plus simple, avec le moins de code | 5.3.3 | ✅ |
| OmniRoute | Passerelle qui bascule vers un autre modèle d'IA quand un quota est épuisé | 3.8.50 | ✅ |
| Graphify | Carte (graphe) du projet que Claude lit avant de chercher | 0.9.127 | ✅ |
| Headroom | Compresse le contexte pour économiser des jetons | 0.45.0 | ✅ |
| MemPalace | Mémoire à long terme, locale | 3.12.0 | ✅ CLI + plugin |
| uv (outil technique) | Installe les outils Python dans des environnements isolés | 0.13.13 | ✅ |

---

## 1. agent-skills (Addy Osmani)

- **Source** : https://github.com/addyosmani/agent-skills
- **Utilité** : environ 26 compétences qui font suivre à Claude les étapes d'un vrai développeur senior : écrire une spécification, découper en tâches, tester d'abord, relire, sécuriser, vérifier l'accessibilité et les performances, préparer la mise en production.
- **Installation**
  ```powershell
  claude plugin marketplace add https://github.com/addyosmani/agent-skills.git
  claude plugin install agent-skills@addy-agent-skills
  ```
- **Utilisation** : les commandes `/spec`, `/plan`, `/build`, `/test`, `/review` et `/ship`. Les compétences se déclenchent aussi toutes seules selon la tâche, par exemple « fais une revue de ce changement ». Il ajoute aussi des agents spécialisés : revue de code, sécurité, accessibilité, performances web, tests.

## 2. frontend-design (Anthropic, officiel)

- **Source** : place de marché officielle `anthropics/claude-plugins-official`
- **Utilité** : le meilleur outil de « design front-end » pour Claude Code. Il pousse Claude à choisir une vraie direction visuelle (typographie, couleurs, mise en page) plutôt qu'un gabarit générique.
- **Installation**
  ```powershell
  claude plugin install frontend-design@claude-plugins-official
  ```
- **Utilisation** : rien à faire. Il s'active dès que vous demandez de créer ou de refaire une page ou un composant, par exemple « refais la page Modèles ».

## 3. Playwright (plugin officiel, serveur MCP de Microsoft)

- **Source** : place de marché officielle ; serveur `@playwright/mcp` (https://github.com/microsoft/playwright-mcp)
- **Utilité** : Claude ouvre un navigateur, clique, remplit des formulaires, lit la console et prend des captures d'écran, pour tester l'app comme le ferait un humain.
- **Installation**
  ```powershell
  claude plugin install playwright@claude-plugins-official
  npx -y @playwright/mcp@latest --version
  ```
  La seconde commande précharge le serveur. Sans elle, sur une connexion lente, le premier démarrage dépasse le délai de 30 secondes.
- **Utilisation** : par exemple « lance l'app et teste la création d'un CV ». Le code de l'app ne contient pas de tests Playwright : ce n'était pas demandé.

## 4. ponytail (Dietrich Gebert)

- **Source** : https://github.com/DietrichGebert/ponytail
- **Utilité** : mode « développeur senior paresseux ». Claude écrit le minimum de code qui résout vraiment le problème, sans abstraction inutile. Chaque raccourci est marqué en commentaire, pour pouvoir y revenir.
- **Installation normale**
  ```powershell
  claude plugin marketplace add DietrichGebert/ponytail
  claude plugin install ponytail@ponytail
  ```
  Avec la connexion lente, le clone complet échouait. Le plugin a donc été installé depuis une copie partielle du dépôt officiel (sans les images), rangée dans `C:\Users\USER\.claude\plugin-sources\ponytail`. Pour le mettre à jour :
  ```powershell
  git -C "$env:USERPROFILE\.claude\plugin-sources\ponytail" pull
  ```
  ```powershell
  claude plugin marketplace update ponytail
  ```
- **Utilisation** : il est actif par défaut.
  - `/ponytail` : voir ou changer le niveau (lite, full, ultra)
  - `/ponytail-help` : l'aide
  - `/ponytail-review` : la revue d'un changement
  - `/ponytail-audit` : l'audit de tout le dépôt
  - `/ponytail-debt` : la liste des raccourcis laissés dans le code

## 5. OmniRoute

- **Source** : https://github.com/cheaper-inference/OmniRoute (anciennement diegosouzapw/OmniRoute), paquet npm `omniroute`
- **Utilité** : un serveur local qui rassemble des centaines de fournisseurs d'IA derrière une seule adresse, compatible avec l'API d'OpenAI. On définit une chaîne de modèles : si le quota de l'un est épuisé ou s'il tombe en panne, la requête passe au suivant.
- **Installation**
  ```powershell
  npm install -g --ignore-scripts --include=optional omniroute
  ```
- **Utilisation**
  1. Lancez `omniroute`, puis ouvrez http://localhost:20128.
  2. Créez un mot de passe et ajoutez vos fournisseurs avec **vos** clés d'API. Ne les mettez jamais dans le dépôt.
  3. Pour vos outils de code : `omniroute run claude --model auto`, ou `claude mcp add --transport http omniroute http://localhost:20128/api/mcp/stream`.
- **À ne pas confondre** : OmniRoute sert **votre poste de développement**. Il ne change rien pour les utilisateurs de douzCv. Pour que l'app continue de marcher quand le quota Gemini est épuisé, il faudrait ajouter un **repli** dans `server/models/gemini.model.js` : en cas d'erreur de quota, rappeler un autre fournisseur dont la clé est dans les variables d'environnement Vercel. C'est une modification du code, qui reste à décider.

## 6. Graphify

- **Source** : https://github.com/safishamsi/graphify. Le paquet PyPI officiel s'appelle `graphifyy`, avec deux « y ».
- **Utilité** : transforme le projet en graphe de connaissances (fichiers, fonctions, liens entre eux). Il produit une page HTML interactive et un rapport d'architecture. Claude consulte ce graphe au lieu de fouiller tous les fichiers, ce qui fait gagner du temps et des jetons.
- **Installation**
  ```powershell
  uv tool install graphifyy
  ```
  ```powershell
  graphify install
  ```
  La seconde commande crée la compétence dans `~/.claude/skills/graphify` et une section dans `~/.claude/CLAUDE.md`. Ce sont des réglages de votre compte, pas du dépôt.
- **Utilisation** : dans Claude Code, tapez `/graphify .` à la racine du projet. Le résultat va dans `graphify-out/`. Ajoutez ce dossier au `.gitignore` si vous ne voulez pas le commiter. Le code est analysé sur votre PC. Les documents et images, eux, sont envoyés à Claude pour en extraire les concepts.

## 7. Headroom

- **Source** : https://github.com/headroomlabs-ai/headroom, paquet PyPI `headroom-ai`
- **Utilité** : un proxy local qui compresse ce que Claude Code renvoie à chaque tour (historique, résultats d'outils) avant l'envoi à l'API. L'éditeur annonce 15 à 80 % de jetons en moins sur les longues sessions. Les originaux restent sur votre PC et peuvent être récupérés au besoin.
- **Installation**
  ```powershell
  uv tool install --python 3.13 "headroom-ai[all]"
  ```
- **Utilisation** : dans un terminal, `headroom wrap claude` lance Claude Code en ligne de commande avec la compression. Pour annuler : `headroom unwrap claude`. Il s'applique à Claude Code dans un terminal, pas à l'onglet Code de l'app Claude Desktop.

## 8. MemPalace

- **Source** : https://github.com/MemPalace/mempalace, paquet PyPI `mempalace`. Seuls sources officielles : ce dépôt, PyPI et mempalaceofficial.com ; d'autres sites l'imitent.
- **Utilité** : une mémoire locale et durable pour Claude. Il range vos projets et vos anciennes conversations dans une base consultable, et Claude y cherche avant de répondre. Tout reste sur votre PC.
- **Installation**
  ```powershell
  uv tool install mempalace
  ```
  Pour le plugin Claude Code (serveur MCP, hooks de sauvegarde automatique et commandes) :
  ```powershell
  claude plugin marketplace add MemPalace/mempalace
  ```
  ```powershell
  claude plugin install mempalace@mempalace
  ```
  Avec la connexion lente, le plugin a été installé depuis une copie partielle du dépôt officiel, qui ne contient que le dossier `.claude-plugin`. Elle est rangée dans `C:\Users\USER\.claude\plugin-sources\mempalace`. Pour la mettre à jour :
  ```powershell
  git -C "$env:USERPROFILE\.claude\plugin-sources\mempalace" pull
  ```
  ```powershell
  claude plugin marketplace update mempalace
  ```
- **Utilisation**
  - `mempalace init C:\Users\USER\Pictures\Generateur_cv-main` : créer la mémoire du projet. Cette étape télécharge un modèle d'environ 300 Mo.
  - `mempalace mine C:\Users\USER\Pictures\Generateur_cv-main` : indexer les fichiers.
  - `mempalace mine $env:USERPROFILE\.claude\projects --mode convos` : importer vos anciennes conversations Claude Code.
  - `mempalace search "…"` : chercher dans la mémoire.

---

## Outil technique : uv

- **Source** : https://github.com/astral-sh/uv (PyPI `uv`)
- **Rôle** : installe Graphify, Headroom et MemPalace chacun dans son propre environnement, pour éviter les conflits. Les commandes `graphify`, `headroom` et `mempalace` sont dans `C:\Users\USER\.local\bin`.
- **Emplacement** : `C:\Users\USER\AppData\Roaming\Python\Python314\Scripts\uv.exe`. Ce dossier n'est pas dans le PATH : pour taper simplement `uv`, ajoutez-le au PATH.

## Vérifier que tout est en place

```powershell
claude plugin list
```
```powershell
omniroute --version; graphify --version; headroom --version; mempalace --version
```
