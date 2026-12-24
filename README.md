<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/logo-horizontal-tagline-mono-white.svg">
    <img src="public/brand/logo-horizontal-tagline.svg" alt="LİTAN — Gestion du matériel" height="120">
  </picture>
</p>


<p align="center">
  <a href="https://github.com/Moudjib16/Plateforme-de-gestion-du-materiels-labo-LITAN/actions/workflows/ci.yml"><img src="https://github.com/Moudjib16/Plateforme-de-gestion-du-materiels-labo-LITAN/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Next.js-16.5-243043?logo=nextdotjs&logoColor=white" alt="Next.js 16.5">
  <img src="https://img.shields.io/badge/React-19-243043?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/PostgreSQL-16-243043?logo=postgresql&logoColor=white" alt="PostgreSQL 16">
  <img src="https://img.shields.io/badge/Prisma-6.19-243043?logo=prisma&logoColor=white" alt="Prisma 6.19">
  <img src="https://img.shields.io/badge/Tailwind-4-FD6D01?logo=tailwindcss&logoColor=white" alt="Tailwind 4">
</p>

**LİTAN** est la plateforme de gestion du matériel du laboratoire LITAN (ESTIN) : inventaire, stock de composants, emprunts, maintenance, demandes internes, journal et tableau de bord. Une seule application web, en français, pensée pour l'intranet du labo.

Projet Scrum de l'équipe **LOTA GROUP** — quatre sprints d'une semaine, release les 29–30 décembre 2026.

Suivi : [tableau GitHub Projects](https://github.com/users/Moudjib16/projects/2) · [sprints (milestones)](https://github.com/Moudjib16/Plateforme-de-gestion-du-materiels-labo-LITAN/milestones) · [documentation](docs/README.md)

---

## Ce que fait la plateforme

| Domaine | Contenu | Sprint |
| --- | --- | --- |
| **Authentification** | Connexion identifiant/mot de passe, 5 rôles, verrouillage après 5 échecs, session 30 min | S1 |
| **Inventaire** | Matériel, catégories, emplacements, fournisseurs, recherche et filtres | S1–S2 |
| **Stock** | Composants, seuils, entrées/sorties, alerte de stock faible | S2 |
| **Emprunts** | Demande, validation par le responsable, retour, affectation durable | S2–S3 |
| **Maintenance** | Signalement de panne, interventions, plans préventifs, QR codes | S3 |
| **Pilotage** | Journal des accès, tableau de bord, exports Excel/PDF | S4 |

## Architecture

Monolithe Next.js : le rendu et l'API vivent dans la même application, une seule base PostgreSQL.

```mermaid
flowchart LR
  B[Navigateur] --> P[Next.js App Router]
  P --> R[Server Components]
  P --> A[Route handlers /api]
  R --> S[Services src/lib/services]
  A --> S
  S --> Z[Zod + RBAC]
  S --> O[(Prisma)]
  O --> D[(PostgreSQL)]
```

- **Lectures** : Server Component → service → Prisma, sans `fetch` interne.
- **Écritures** : formulaire → `POST/PATCH /api/<ressource>` → Zod → session + RBAC → service (transaction) → journal.
- **Auth** : Auth.js v5, provider Credentials, JWT en cookie `httpOnly`, rôle dans le token.

```
src/
  app/                 pages et route handlers
    login/             connexion
    api/auth/          Auth.js
    api/health/        état de l'app et de la base
  components/ui/       primitives (bouton, champ, tableau…)
  lib/
    prisma.ts          singleton Prisma
    rbac.ts            matrice des rôles
    errors.ts          enveloppe d'erreur unique
    audit.ts           journal transactionnel
    services/          logique métier
    validation/        schémas Zod
  auth.ts              configuration Auth.js
  proxy.ts             garde de session (Next 16)
prisma/
  schema.prisma        modèle de données
  migrations/          SQL versionné
  seed.ts              données de démonstration
docs/                  architecture, modèle, API, contribution, ADR
public/brand/          logos, wordmark, favicon, palette
```

Détails : [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md) · [`docs/API-CONVENTIONS.md`](docs/API-CONVENTIONS.md) · index complet : [`docs/README.md`](docs/README.md)

## Démarrage

Prérequis : Node.js 22 ou plus récent, et Docker Desktop (ou Docker Engine avec Compose) lancé.

D'abord, créer `.env` et remplir `AUTH_SECRET`. Sans lui, Docker Compose refuse de démarrer, même la base seule :

```bash
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Coller le résultat de la deuxième commande entre les guillemets de `AUTH_SECRET=""` dans `.env`. Ensuite :

```bash
npm install
npm run db:up                 # démarre PostgreSQL dans Docker
npm run db:migrate            # applique les migrations
npm run db:seed               # 5 comptes, 3 matériels, 2 composants, 1 emprunt
npm run dev                   # http://localhost:3000
```

Pour vérifier que tout marche, ouvrir http://localhost:3000/api/health : la page doit afficher `{"status":"ok","db":"up"}`.

Comptes de démo : `admin`, `lead`, `member`, `associate`, `guest`. Leur mot de passe est `SEED_ADMIN_PASSWORD` s'il est rempli dans `.env`, sinon le mot de passe de développement défini dans `prisma/seed.ts`.

### Démo en ligne (Vercel)

URL de démonstration : **https://plateforme-de-gestion-du-materiels.vercel.app**

Comptes de test (mot de passe commun : `ChangeMe123!`) :

| Identifiant | Rôle | Accès |
| --- | --- | --- |
| `admin` | Administrateur (`ADMIN`) | Accès complet : tableau de bord, inventaire, stock, maintenance & plans préventifs, exports Excel/PDF, journal, comptes, référentiels, étiquettes QR |
| `lead` | Responsable d'équipe (`TEAM_LEAD`) | Validation/refus et retours d'emprunts de son équipe, suivi des demandes |
| `member` | Membre permanent (`MEMBER`) | Catalogue, historique matériel, demandes d'emprunt, signalement de panne, déclaration de besoin |
| `associate` | Membre associé (`ASSOCIATE`) | Mêmes droits opérationnels que `member` |
| `guest` | Invité (`GUEST`) | Consultation du catalogue en lecture seule (sans historique ni actions) |

### Repartir d'une base propre

```bash
npm run db:reset              # efface toutes les données, réapplique les migrations, relance le seed
```

Seulement sur la base de développement : la commande supprime tout.

### Tout en Docker

L'image de l'application ne contient pas la CLI Prisma : les migrations et le seed se lancent depuis le poste. Faire d'abord les étapes ci-dessus jusqu'à `npm run db:seed`, puis :

```bash
docker compose up --build     # base + application sur http://localhost:3000
```

### Problèmes fréquents

| Symptôme | Cause | Solution |
| --- | --- | --- |
| `db:up` signale le port 5432 occupé, ou `db:migrate` échoue sur une authentification refusée | Un PostgreSQL est déjà installé sur le poste et utilise le port 5432 | Dans `.env`, mettre `POSTGRES_PORT=5433` et remplacer `localhost:5432` par `localhost:5433` dans `DATABASE_URL`, puis relancer `npm run db:up` |
| `npm run db:up` ou `docker compose` affiche `AUTH_SECRET est requis` | `AUTH_SECRET` est vide dans `.env` (Compose le vérifie pour tout le fichier, même pour démarrer la base seule) | Le générer avec la commande du début de « Démarrage » |
| `npm install` échoue avec `ECONNRESET` | Coupure réseau pendant le téléchargement | Relancer `npm install` |
| `npm install` affiche un avertissement `allow-scripts` | npm 11 bloque par défaut les scripts d'installation | Rien à faire : Prisma et `tsx` fonctionnent quand même |

### Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | serveur de développement |
| `npm run build` / `start` | build de production / serveur |
| `npm test` | Vitest |
| `npm run typecheck` | `next typegen && tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:up` | démarre PostgreSQL dans Docker |
| `npm run db:migrate` | migration Prisma |
| `npm run db:seed` | données de démonstration |
| `npm run db:reset` | efface la base de dev, réapplique les migrations et le seed |
| `npm run db:studio` | Prisma Studio |

La CI exécute validation du schéma, tests, typecheck, lint et build sur chaque PR.

## Identité visuelle

La marque vit dans [`public/brand/`](public/brand/README.md) : SVG dessinés à la main, aucun texte non vectorisé.
Palette unique — navy `#243043`, orange `#FD6D01`, gris `#565D66` — exposée en tokens Tailwind dans `src/app/globals.css`.
Le favicon de l'application est `src/app/icon.svg`.

## Workflow DevOps

Branche par story, PR obligatoire, CI `verify` (tests, typecheck, lint, build) avant merge,
tags `vX.Y.Z` qui publient une image Docker sur GHCR et une GitHub Release.
Détail : [`docs/DEVOPS.md`](docs/DEVOPS.md).

## Déploiement intranet (HTTPS)

Caddy en façade TLS interne, application et base non exposées, migrations via un service dédié :

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml build
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm migrate
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Procédure complète (certificat racine interne, vérifications, sauvegarde, retour arrière) :
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Sécurité

Mots de passe bcrypt, verrouillage après 5 échecs, limite de 10 tentatives / 15 min par IP,
cookie `httpOnly`, en-têtes de sécurité, journal des connexions.
Détail et limites : [`docs/SECURITY.md`](docs/SECURITY.md).

## Équipe

Équipe **11 — LOTA GROUP** (ESTIN) :

| Nom complet (ESTIN) | Compte GitHub | Rôle Scrum | Domaine |
| --- | --- | --- | --- |
| Mokrane Aichour | [@0xA1M](https://github.com/0xA1M) | Product Owner | priorités, tests d'acceptation, QR, sauvegardes, i18n FR/EN |
| Foudi Mohammed Islam (Islem Foudi) | [@Shiyuki99](https://github.com/Shiyuki99) | Scrum Master | cérémonies, emprunts, demandes, maintenance préventive, notifications |
| Kadache Ahmed Rami | [@Kadacheahmedrami](https://github.com/Kadacheahmedrami) | Développeur, référent technique | dépôt, auth, rôles, maintenance, journal, déploiement HTTPS |
| Zerrougue Abdelmoudjib | [@Moudjib16](https://github.com/Moudjib16) | Développeur | modèle de données, matériel, recherche, historique, exports Excel/PDF |
| Kara Mohamed Mortada | [@H3xKatana](https://github.com/H3xKatana) | Développeur, référent UX | maquettes, stock, tableau de bord, interface mobile |

Règles de contribution : [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md).
