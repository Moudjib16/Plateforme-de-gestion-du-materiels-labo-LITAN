# Workflow DevOps — LİTAN

Comment le code passe de la branche locale à l'intranet, et ce qui doit être vert à chaque étape.

## Vue d'ensemble

```mermaid
flowchart LR
  A[branche feat/LIT-xx] --> B[PR vers main]
  B --> C{CI verify}
  C -->|rouge| D[corriger]
  D --> C
  C -->|vert| E[relecture binôme]
  E -->|1 approbation| F[merge]
  F --> G[main vert]
  G --> H[tag vX.Y.Z]
  H --> I[Release: image + notes]
  I --> J[intranet HTTPS]
```

## Branches

| Branche | Rôle | Durée de vie |
| --- | --- | --- |
| `main` | vérité, toujours verte, PR obligatoire | permanente |
| `feat/LIT-xx-slug` | une story | le sprint |
| `fix/LIT-xx-slug` | correctif ciblé | courte |
| `chore/…`, `docs/…` | outillage, documentation | courte |

Un commit direct sur `main` est une erreur. Une branche ne vit pas au-delà de son sprint.

## Pipeline CI (`verify`)

Déclenché sur chaque PR et sur `main`. Ordre :

1. `npm ci` (lockfile commité)
2. `prisma validate` + `prisma generate`
3. `npm test` — Vitest, un test par invariant métier
4. `npm run typecheck` — `next typegen && tsc --noEmit`
5. `npm run lint`
6. `npm run build`

Une PR ne se merge qu'avec **`verify` vert**. Le statut de branche exigé est `verify`.

## Relecture

- Un autre membre approuve (binômes : Kadache ↔ Abdelmoudjib, Kara ↔ Islem, Mokrane côté fonctionnel).
- L'auteur répond aux remarques, ne les ignore pas.
- Modifier après approbation annule l'approbation.

## Versions et releases

SemVer simple : `MAJOR.MINOR.PATCH`.

| Type | Exemple | Quand |
| --- | --- | --- |
| MAJOR | `1.0.0` | release finale du 30 déc. |
| MINOR | `0.2.0` | fin de sprint (démo) |
| PATCH | `0.2.1` | correctif déployé |

Créer une release :

```bash
git tag v0.2.0
git push origin v0.2.0
```

Le workflow `release.yml` rejoue tout le pipeline, construit l'image Docker, la pousse sur
`ghcr.io/<owner>/<repo>:v0.2.0` (et `:latest`), puis crée la GitHub Release avec les notes générées.

## Environnements

| Environnement | Base | Où | Notes |
| --- | --- | --- | --- |
| local | Neon ou Postgres Docker | chaque machine | `.env` local, jamais commité |
| CI | aucune base pour les tests unitaires | GitHub Actions | `prisma validate` seulement |
| intranet | PostgreSQL du labo | serveur ESTIN | HTTPS via reverse proxy (TECH-05) |

## Secrets

- `.env` ignoré ; `.env.example` documente chaque variable.
- `AUTH_SECRET` généré avec `npx auth secret`, stocké hors dépôt.
- En CI, `GITHUB_TOKEN` suffit ; aucun secret applicatif n'est nécessaire au build.
- Un secret qui fuit : rotation immédiate, mention au daily.

## Emails et rappels de retard (LIT-25)

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` configurent le relais SMTP de l'intranet (`SMTP_SECURE=true` active TLS implicite ; l'authentification `AUTH PLAIN` n'est autorisée que sur une connexion sécurisée). Sans `SMTP_HOST`, les emails sont seulement journalisés dans les logs de l'application : pratique en dev, insuffisant en production.
- Les décisions d'emprunt (validation et refus) envoient un email au demandeur ; un échec SMTP est journalisé sans annuler la décision.
- Les rappels de retour en retard partent par `POST /api/notifications/overdue`, idempotent grâce à `Loan.overdueReminderSentAt`. Le cron de l'hôte (ou un timer systemd) l'appelle une fois par jour avec le jeton `NOTIFICATIONS_CRON_SECRET` :

```cron
0 8 * * * curl -fsS -X POST -H "Authorization: Bearer $NOTIFICATIONS_CRON_SECRET" https://litan.estin.dz/api/notifications/overdue
```

Un administrateur connecté peut aussi déclencher la route manuellement. Le jeton se génère avec `openssl rand -base64 32` et se stocke hors dépôt.

## Déploiement intranet (TECH-05)

1. `docker compose pull` puis `docker compose up -d`.
2. Migrations appliquées explicitement (`npx prisma migrate deploy`), pas au démarrage du conteneur.
3. Reverse proxy Nginx/Caddy : TLS, redirection HTTP→HTTPS, `limit_req`/`limit_conn` (DDoS applicatif).
4. Vérifier `GET /api/health` puis parcours de connexion.

## Sauvegarde et restauration (TECH-04)

- **Automatique** : le service compose `backup` démarre avec `docker compose up -d` et écrit
  un dump `pg_dump --format=custom` dans le volume `backup_data` (`/backups`), au démarrage
  puis toutes les 24 h. Rétention : `BACKUP_KEEP_DAYS` (7 jours par défaut).
- **Manuelle** : `docker compose exec backup sh /scripts/backup-db.sh`, ou en local
  `BACKUP_DIR=./backups sh scripts/backup-db.sh` (variables `PG*` ou `POSTGRES_*`).
- **Vérification** : `sh scripts/check-backup-restore.sh` sauvegarde, restaure dans une base
  jetable, compare les données et vérifie le garde-fou anti-écrasement.
- **Restauration** : `sh scripts/restore-db.sh <dump> <base-cible>` (ou dans le conteneur
  `docker compose exec backup sh /scripts/restore-db.sh /backups/<dump> <base-cible>`).
  Le script refuse d'écraser la base source sans `ALLOW_OVERWRITE=1` ; toujours tester la
  restauration dans une base de test avant une remise en production.

## Retour arrière

- Image précédente : `docker compose up -d` avec le tag N-1.
- Base : restaurer le dump quotidien du service `backup` (voir Sauvegarde et restauration),
  jamais de migration destructive sans sauvegarde.
- Une migration déjà appliquée ne se réécrit pas : en créer une nouvelle.

## Tableau de bord et cérémonies

- GitHub Projects : À faire → En cours → En revue → Terminé.
- Une carte passe « En revue » à l'ouverture de la PR, « Terminé » au merge et à la démo.
- Daily 15 min, planning le mardi, review + rétro le lundi.

## Definition of Done (rappel)

Critères d'acceptation vérifiés · CI verte · PR approuvée · tests ajoutés · Chrome/Firefox/Edge ·
interface en français · migration + `docs/DATA-MODEL.md` à jour si le schéma change.
