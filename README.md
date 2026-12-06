# 2AI — Plateforme de test et de comparaison de modèles d'IA

Application web construite avec **Next.js 16**, **React 19**, **TypeScript**, **Tailwind CSS v4** et **PostgreSQL / Drizzle ORM** pour tester, comparer et mesurer différents LLM via **FreeLLMAPI** (routeur local multi-fournisseurs) et **OpenRouter**.

---

## Fonctionnalités

- **Chat IA (`/`)** : discussion en streaming SSE avec suivi en direct de la latence, du temps jusqu'au premier token (`TTFT`), du nombre de tokens, du débit (`tok/s`) et du coût estimé.
- **Comparateur (`/comparateur`)** : exécution parallèle d'un même prompt sur 2 à 4 modèles avec classement automatique (plus rapide, plus économique, réponse la plus longue).
- **Catalogue des modèles (`/modeles`)** : recherche, filtres par fournisseur/tarification et grille tarifaire (`FreeLLMAPI` & `OpenRouter`).
- **Métriques (`/metriques`)** : statistiques agrégées (`24h`, `7d`, `30d`), latence P50/P95, consommation par fournisseur et export CSV / JSON.
- **Bibliothèque (`/bibliotheque`)** : sauvegarde et réutilisation de prompts.
- **Clés & réglages (`/reglages`)** : gestion **BYOK** (*Bring Your Own Key* stockée uniquement dans le `sessionStorage` du navigateur), paramètres par défaut (température, `maxTokens`, prompt système) et état du service (`/api/health`).

---

## Prérequis

- **Node.js** 20+ et **npm**
- **PostgreSQL** (optionnel pour le chat/comparateur, requis pour les métriques, logs, bibliothèque de prompts et rate limiting persistant)
- **FreeLLMAPI** démarré en local (port par défaut `31415`) et/ou une clé **OpenRouter**

---

## Installation et configuration

1. **Installer les dépendances** :
   ```bash
   npm install
   ```

2. **Configurer les variables d'environnement** dans `.env.local` à la racine du projet :
   ```env
   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db

   # FreeLLMAPI (routeur local OpenAI-compatible)
   FREELLMAPI_BASE_URL=http://127.0.0.1:31415/v1
   FREELLMAPI_API_KEY=freellmapi-votre-cle

   # OpenRouter (optionnel)
   OPENROUTER_API_KEY=sk-or-v1-votre-cle

   # Limites de requêtes (optionnel, valeurs par défaut ci-dessous)
   RATE_LIMIT_IP_MINUTE=20
   RATE_LIMIT_IP_DAY=240
   FREE_GLOBAL_DAILY_QUOTA=600
   ```

3. **Initialiser la base PostgreSQL** (si PostgreSQL est démarré) :
   ```bash
   npx drizzle-kit push
   ```

4. **Lancer le serveur de développement** :
   ```bash
   npm run dev
   ```
   L'application est accessible sur [http://localhost:3000](http://localhost:3000).

---

## Scripts disponibles

| Commande | Description |
| --- | --- |
| `npm run dev` | Démarre Next.js en développement (`--webpack`) |
| `npm run dev:turbo` | Démarre Next.js en développement avec Turbopack |
| `npm run build` | Compile le bundle de production |
| `npm run start` | Démarre le serveur de production |
| `npm run typecheck` | Vérifie le typage TypeScript (`tsc --noEmit`) |
| `npm run lint` | Exécute ESLint sur le projet |

---

## Routes API principales

- `POST /api/chat` — Complétion unitaire (streaming SSE ou JSON)
- `POST /api/compare` — Exécution parallèle sur 2 à 4 modèles
- `GET /api/models` — Catalogue des modèles, statut des clés serveur et quotas
- `GET /api/stats` — Statistiques agrégées sur `24h`, `7d` ou `30d`
- `GET /api/logs` — Journal des requêtes (métriques seules, sans stockage des prompts ni des clés)
- `GET /api/export` — Export des journaux aux formats `json`, `json-download` ou `csv`
- `GET /api/prompts` · `POST /api/prompts` · `DELETE /api/prompts` — Gestion des prompts enregistrés
- `GET /api/health` — Vérification de l'état de l'application et de PostgreSQL

---

## Sécurité et confidentialité

- Les clés API saisies dans l'interface **BYOK** restent dans le `sessionStorage` de l'onglet et ne sont jamais enregistrées en base de données.
- Les fichiers `.env`, `.env.local` et `.env.*.local` sont exclus du suivi Git via `.gitignore`.
