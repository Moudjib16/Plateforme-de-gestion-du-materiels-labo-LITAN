# LITAN — Plateforme de gestion du matériel

Monolithe Next.js (App Router) + PostgreSQL + Prisma + Auth.js. Le backlog et les sprints vivent dans les issues et milestones GitHub du dépôt.

## Démarrage

```bash
cp .env.example .env          # puis renseigner AUTH_SECRET (npx auth secret)
npm install
npm run db:up                 # PostgreSQL dans Docker
npm run db:migrate            # crée les tables
npm run db:seed               # compte admin, mot de passe = SEED_ADMIN_PASSWORD
npm run dev                   # http://localhost:3000
```

Tout en Docker : appliquer d'abord les migrations (`npm run db:migrate`), puis `docker compose up --build`. L'image ne contient pas le CLI Prisma, donc les migrations ne sont pas lancées au démarrage.

## Vérifications

```bash
npm run typecheck
npm run lint
npm run build
```

La CI (`.github/workflows/ci.yml`) exécute ces trois commandes sur chaque PR.

## Documentation

| Document | Contenu |
| --- | --- |
| `docs/ARCHITECTURE.md` | structure du code, flux, où vit chaque domaine |
| `docs/DATA-MODEL.md` | entités, contraintes, transitions d'état |
| `docs/API-CONVENTIONS.md` | contrat des routes, erreurs, RBAC |
| `docs/adr/001-stack.md` | ADR stack |
| `docs/CONTRIBUTING.md` | branches, commits, PR, DoD |

## Agents Claude Code

- `.claude/agents/` — architect, backend, frontend, reviewer, devops
- `.claude/skills/litan-conventions/` — conventions du projet

## Endpoints

- `GET /api/health` — état de l'app et de la base
- `/login` — connexion (identifiant / mot de passe)
