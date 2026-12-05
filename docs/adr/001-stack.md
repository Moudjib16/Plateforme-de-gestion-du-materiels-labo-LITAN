# ADR 001 — Stack technique

- **Statut** : proposée — à valider en sprint review le 7 déc. 2026
- **Décideurs** : toute l'équipe LOTA GROUP
- **Remplace** : néant

## Contexte

Le cahier des charges impose une application web intranet de gestion du matériel du laboratoire LITAN : authentification par rôles, inventaire, stock, emprunts, maintenance, demandes, journal. Contraintes réelles : cinq développeurs étudiants, quatre semaines de développement, livraison ferme le 30 décembre 2026, déploiement sur un intranet avec HTTPS, et aucun budget d'infrastructure.

La stack doit être maîtrisée par l'équipe, démarrer en une commande, et permettre à chaque membre de livrer une story de bout en bout (base, API, écran).

## Décision

| Couche | Choix | Version |
| --- | --- | --- |
| Framework | Next.js (App Router) | 16.5 |
| Langage | TypeScript | 5.x |
| Base | PostgreSQL | 16 |
| ORM | Prisma | 6.19 |
| Auth | Auth.js / NextAuth | 5.0.0-beta.32 (provider Credentials) |
| Style | Tailwind CSS | 4 |
| Validation | Zod | 4.x |
| Exécution | Docker Compose (`db` + `app`) | — |

Monolithe unique : l'API vit dans `src/app/api`, l'interface dans `src/app`. Pas de backend séparé.

## Justification

- **Un seul déploiement, un seul langage.** L'équipe écrit du TypeScript partout ; pas de contexte Django/Laravel + React à synchroniser.
- **Prisma + PostgreSQL** donnent le modèle de données typé une fois pour toutes, des migrations versionnées et des transactions fiables pour les règles de stock et d'emprunt.
- **Auth.js Credentials** couvre exactement LIT-01 (identifiant/mot de passe, hachage, session expirante) sans fournisseur externe, sans dépendance réseau.
- **Tailwind** accélère l'UI responsive exigée par TECH-03.
- **Docker Compose** rend l'environnement reproductible sur les cinq machines, Windows inclus.

## Conséquences

Positives :
- Une commande lance la base et l'app ; les migrations sont reproductibles.
- Un même schéma Zod sert le formulaire et le handler.
- Le déploiement intranet sera un `docker compose up` derrière un reverse proxy TLS.

Négatives / risques :
- Next.js App Router impose une séparation claire serveur/client ; mauvaise compréhension = erreurs d'hydratation. Mitigation : conventions d'`ARCHITECTURE.md` et revue croisée.
- Auth.js v5 n'est jamais sorti en stable (`5.0.0-beta.32`) et l'équipe Better Auth ne le maintient qu'en correctifs de sécurité. Mitigation : provider Credentials uniquement, implémentation de référence dans `src/auth.ts`, repli documenté sur Auth.js v4.
- Sessions JWT : désactiver un compte ou changer un rôle ne prend effet qu'à l'expiration du token (≈30 min), sauf revérification en base dans le callback `jwt`. Assumé : les écrans d'administration préviennent que le changement n'est pas immédiat.
- Prisma ne gère pas les contraintes d'exclusion PostgreSQL (`btree_gist`) : le chevauchement d'emprunts est vérifié en transaction avec `SELECT … FOR UPDATE` sur le matériel. Acceptable au volume attendu ; à durcir en base si le besoin apparaît.
- Le monolithe unique couplera UI et API ; assumé, l'équipe est unique et le produit petit.

## Alternatives écartées

| Alternative | Pourquoi non |
| --- | --- |
| Django REST + React séparés | Deux langages, deux dépôts ou deux builds, un CORS et une authentification à recâbler — trop de surface pour quatre semaines. |
| Laravel + Blade | Stack la moins maîtrisée de l'équipe ; pas de composants réactifs pour le tableau de bord. |
| Better Auth | Alternative crédible à Auth.js, mais la doc et l'écosystème sont moins stables pour Server Components en décembre ; on garde Auth.js et on documente le repli. |
| Supabase / Firebase | Dépendance à un service externe, alors que le déploiement est intranet fermé. |
| SQLite | Pas de contraintes concurrentes fiables pour les emprunts ; PostgreSQL est trivial avec Compose. |
| Server Actions uniquement | Moins universelles pour les exports et le futur mobile ; un seul mécanisme (route handlers) est plus simple à normer. |

## Suivi

Décision revue au sprint review du 7 décembre. Si un blocage majeur apparaît sur Auth.js v5, repli documenté sur Auth.js v4 plutôt que changement de stack.
