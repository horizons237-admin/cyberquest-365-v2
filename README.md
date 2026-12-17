# CyberQuest 365

> **Un lab par jour. 365 quêtes pour maîtriser la cyber, l'IA et le DevSecOps.**  
> One lab a day. 365 quests to master cyber, AI and DevSecOps.  
> Ein Lab pro Tag. 365 Quests für Cyber, KI und DevSecOps.

Monorepo fullstack — calendrier annuel de 365 quêtes (`Q001` → `Q365`), authentification JWT, XP, grades, leaderboard mensuel / annuel / all-time.

**UI** : Français · English · Deutsch (switcher dans le header)

---

## Stack

| Couche | Techno |
|--------|--------|
| Web | React 18 + Vite + Tailwind + lucide-react |
| API | Node.js + Express + Zod + Helmet + rate-limit + pino |
| DB | PostgreSQL 16 + Prisma |
| Auth | JWT access + refresh cookie httpOnly · argon2id |
| Scheduler | node-cron (unlock 00:00 UTC · gel mensuel) |
| Tests | Vitest + Supertest |
| DevOps | Docker Compose |

---

## Démarrage local

Prérequis : Node.js ≥ 20 **Linux** (sous WSL, installer via `nvm` — le `npm` Windows ne fonctionne pas sur `\\wsl.localhost`), Docker.

```bash
git clone https://github.com/horizons237-admin/cyberquest-365.git
cd cyberquest-365

cp .env.example .env
# openssl rand -hex 32  → JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, FLAG_SECRET

npm install
# Le service compose `db` ne publie pas 5432 (prod) → Postgres de dev sur localhost uniquement :
set -a; . ./.env; set +a
docker run -d --name cq365-dev-db -p 127.0.0.1:5432:5432 \
  -e POSTGRES_USER=$POSTGRES_USER -e POSTGRES_PASSWORD=$POSTGRES_PASSWORD -e POSTGRES_DB=$POSTGRES_DB \
  -v cq365_dev_pgdata:/var/lib/postgresql/data postgres:16-alpine
npx prisma migrate deploy
SEED_PREVIEW_UNLOCK=31 npx prisma db seed   # unlock the first N quests now (optional, for local testing)
npm run dev
# API → http://localhost:3000 | Web → http://localhost:5173
npm test   # API tests (need the dev DB); root .env is loaded automatically
```

## Comptes de test

Password: `Quester123!` — `alice@questers.dev` (ADMIN), `bob@questers.dev`, `carol@questers.dev`, … (USER).

## Saison 2027 & phase de test (décembre 2026)

- **Avant le 1er janvier 2027** (`SEASON_START`) : phase de test — tout le monde est **« Non classé »**, l'XP gagnée ne compte pas.
  Pour ouvrir des quêtes aux testeurs : `POST /api/admin/reseed-2027` avec `{"previewUnlockCount": 31}`.
- **Le 31 décembre 2026 à 23:59 UTC** (`SEASON_RESET_AT`) : reset automatique, une seule fois (cron chaque minute + au démarrage) —
  soumissions, scores mensuels et indices effacés, calendrier des 365 quêtes reconstruit avec les vraies dates.
  Les comptes, amis et avatars sont conservés. Le 1er janvier, tout le monde commence **Novice à 0 XP**.
- La page d'accueil affiche le compte à rebours jusqu'à la prochaine quête (`GET /api/labs/today`).

## Challenges (quêtes jouables)

Chaque quête jouable lance une **application volontairement vulnérable** dans un sandbox isolé
(`/api/sandbox/<jeton signé>/…`, iframe + CSP `sandbox` sans `allow-same-origin` : une XSS réussie ne peut pas lire la session CyberQuest).

- **Flag personnel** : `CQ365{…}` dérivé de `FLAG_SECRET` + joueur + quête → partager un flag ne sert à rien.
- **Score calculé côté serveur** : 100 − 15 par indice révélé ; **bonus du jour +20 % XP** si résolue dans les 24 h suivant le déblocage.
- **Solution & correctif** visibles après résolution, ou pour tous 24 h après le déblocage.
- Contenu (titre, mission, théorie, indices, solution) en **EN + FR** (DE → EN).

| Mois | Types de challenge (variantes 0→3, difficulté croissante) |
|------|-----------------------------------------------------------|
| Janvier (31/31 jours) | recon · login côté client · falsification de formulaire · IDOR · session falsifiée · path traversal · injection SQL · XSS |
| Février → décembre | à venir — les jours sans challenge affichent « Bientôt » et ne peuvent pas être soumis |

Ajouter un mois : écrire les templates dans `apps/api/src/challenges/templates/`, les enregistrer et les planifier dans
`apps/api/src/challenges/registry.ts`, ajouter leur solveur dans `apps/api/src/test/challenges.test.ts`, puis
`POST /api/admin/reseed-2027` (⚠️ efface la progression par défaut).

### Flags admin (quêtes sans challenge)

Une quête sans challenge n'est jouable que si un admin lui attribue un flag (`flagHash`, dérivé de `FLAG_SECRET`,
seul `sha256(flag)` est stocké) — utile pour un lab externe.

| Endpoint (ADMIN) | Effet |
|------------------|-------|
| `GET /api/admin/labs/:id/flag` | Affiche le flag à placer dans l'environnement du lab |
| `POST /api/admin/rotate-flags` | Recalcule tous les `flagHash` depuis `FLAG_SECRET` (conserve la progression) |
| `POST /api/admin/reseed-2027` | Régénère les 365 labs 2027 (efface la progression par défaut) |

## Migrations — base de production existante

La base de prod a été créée sans historique de migrations. Une seule fois, après `git pull` :

```bash
# Vérifier qu'aucun pseudo ne diffère que par la casse (sinon la migration d'index échoue)
docker compose exec db psql -U cq365 -d cyberquest365 -c \
  'SELECT lower(pseudo), count(*) FROM users GROUP BY 1 HAVING count(*) > 1;'
# Marquer la baseline comme appliquée, puis appliquer le reste (idempotent) — depuis le conteneur api
docker compose build api
docker compose run --rm api npx prisma migrate resolve --applied 20261216000000_init
docker compose run --rm api npx prisma migrate deploy
```

Puis définir `FLAG_SECRET` dans `.env`, `docker compose up -d --build api`, et appeler `POST /api/admin/rotate-flags`.

## HTTPS

Certificats Let's Encrypt (IP publique) gérés par [vps_ssl_manager](https://github.com/horizons237-admin/vps_ssl_manager) — voir [LETSENCRYPT.md](LETSENCRYPT.md). `certs/` et `acme-webroot/` ne sont pas versionnés.

## i18n

UI fully translated fr / en / de — locales in `apps/web/src/i18n/locales/`.

## Structure

See repository tree: `apps/api`, `apps/web`, `prisma/`, `docker-compose.yml`.

## Licence

Les Questers — pedagogical project.
