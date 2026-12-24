# Agents — politique LİTAN

Ce fichier donne aux agents les faits du projet et les règles de collaboration.
`CLAUDE.md` contient les règles de code et de design ; ne pas les répéter ici.

## Le projet

Plateforme interne de gestion du matériel et des ressources du laboratoire LITAN (ESTIN).
Équipe LOTA GROUP, 5 développeurs, 4 sprints d'une semaine, échéance ferme
**31 décembre 2026**. Monolithe Next.js 16 + PostgreSQL 16 + Prisma 6.19 + Auth.js v5
(beta) + Tailwind 4 + Zod 4. Aucun service externe, aucun budget d'infrastructure.

Versions réelles : lire `package.json`. Décision de stack et risques assumés :
`docs/adr/001-stack.md`.

## Exigences du cahier des charges (source de vérité produit)

Le PDF n'est pas dans le dépôt. Ces dix lignes le résument ; une story qui en sort se
discute en PR, pas en silence.

1. §3.1 Matériel : désignation, référence, catégorie, fournisseur, date d'acquisition,
   localisation, état, utilisateur actuel.
2. §3.1 Recherche et filtrage multicritères (texte, catégorie, état, localisation,
   disponibilité), réponse < 2 s sur 200 matériels.
3. §3.1 QR code ou étiquette attachée au matériel.
4. §3.1 Historique des mouvements et des affectations.
5. §3.2 Composants : nom, type, quantité, emplacement, dates d'entrée et de sortie,
   stock mis à jour automatiquement aux emprunts et retours, alerte de seuil minimal.
6. §4 Maintenance : pannes, réparations, préventif, signalement par l'utilisateur,
   historique des interventions.
7. §5 Besoins : formulaire de déclaration, validation et suivi par les responsables,
   statuts « en attente → validée → en cours → livrée ».
8. §6 Utilisateurs : 5 rôles (administrateur, responsable d'équipe, membre permanent,
   membre associé, invité), permissions, journalisation des actions.
9. §7 Web desktop et mobile, architecture modulaire, français (multilingue prévu),
   Chrome/Firefox/Edge.
10. §7 Sécurité : identifiant/mot de passe, sauvegarde régulière de la base,
    journalisation des accès, déploiement intranet + HTTPS.

## Backlog et calendrier

26 stories `LIT-01` → `LIT-26`, 5 tâches `TECH-01` → `TECH-05`, 8 tâches `DOC-01` →
`DOC-08`. Une issue par story, un milestone par sprint. Le tableau complet (points,
MoSCoW, responsable, critères d'acceptation) est dans
`LITAN – Plan de l'équipe métier (Scrum ESTIN).md` ; rôles, cérémonies et DoD dans
`docs/scrum.md`.

| Sprint | Fin | Contenu |
| --- | --- | --- |
| S0 | 6 déc. | fondations : stack, dépôt, modèle, conception, règles |
| S1 | 7 déc. | LIT-01 à LIT-06 |
| S2 | 14 déc. | LIT-07 à LIT-12 |
| S3 | 21 déc. | LIT-13 à LIT-20 |
| S4 | 28 déc. | LIT-21 à LIT-26, TECH-03, TECH-04, TECH-05 |
| Release | 30 déc. | corrections, démo, rétrospective |

Capacité : ~24 points par sprint. S3 en porte 28, c'est le sprint à surveiller.

Règles fixes :

- Une Must ne sort jamais d'un sprint. Si le temps manque, on retire des Could
  (LIT-23 → LIT-26) et on le dit au daily.
- Aucune story ne se ferme sans ses critères d'acceptation vérifiés par Mokrane (PO).
- Une story = une branche = une PR. Le code ne va jamais sur `main` directement.

## Commandes

```bash
npm run db:up                     # PostgreSQL 16 via Docker Compose
npm run db:migrate                # prisma migrate dev
npm run db:seed                   # 5 comptes de démo + inventaire
npm test && npm run typecheck && npm run lint && npm run build
```

Rien ne se commit avec une de ces quatre commandes rouge. La CI `verify`
(`.github/workflows/ci.yml`) rejoue la même séquence.

## Où vit quoi

- `src/app/` : routage, pages, route handlers (`src/app/api/**`).
- `src/lib/` : logique métier, RBAC (`rbac.ts`), erreurs, pagination, audit, validation Zod.
- `prisma/schema.prisma` : modèle physique ; `docs/DATA-MODEL.md` le décrit et le précède.
- `docs/conception/roles-permissions.md` : matrice action × rôle, avec les écarts assumés.
- `docs/API-CONVENTIONS.md` : contrat des routes, enveloppe d'erreur, codes HTTP.
- `docs/DESIGN.md` : tokens, style de référence (écran de connexion), états.
- `.claude/agents/` : définitions d'agents ; ce fichier décide quand les utiliser.

## Invariants à tester (un test par invariant, dans la PR qui l'introduit)

1. Le stock d'un composant n'est jamais négatif ; une sortie supérieure au stock est refusée.
2. Pas deux emprunts qui se chevauchent sur le même matériel ; vérification en transaction.
3. Un rôle sans permission reçoit 403 côté serveur, pas seulement un menu masqué.
4. Un compte désactivé ne peut plus se connecter ; 5 échecs bloquent 15 minutes.
5. Un matériel archivé sort du catalogue et reste dans l'historique.
6. Une transition de statut ne saute aucune étape et se journalise.
7. Toute écriture métier écrit son `audit()` dans la même transaction.

## Décisions ouvertes (à trancher par le PO, ne pas improviser en code)

- **Validation d'une demande (LIT-19)** : la story dit « responsable d'équipe »,
  `rbac.ts` réserve `request:validate` à ADMIN. Trancher avant S3.
- **Historique et invité (LIT-13)** : `equipment:read` inclut GUEST, l'historique doit
  l'exclure. Correctif côté service attendu.
- **Permissions réutilisées** : la maintenance préventive (LIT-23) n'a pas de clé dédiée et utilise `intervention:manage` (ADMIN), écart assumé dans `docs/conception/roles-permissions.md`.
- **Multilingue (LIT-26)** : le CDC demande de « prévoir », la story est Could. Tant que
  LIT-26 n'est pas commencée, aucun texte visible ne se code en dur dans un composant.

## État au 6 décembre 2026

- Sprint 0 : 1 issue ouverte sur 15, DOC-07 (maquettes des écrans Must, `docs/maquettes/`),
  à clôturer ou à replanifier explicitement.
- Sprint 1 : LIT-01 et LIT-03 fermées (connexion, RBAC, rate limit, audit de connexion).
  LIT-02, LIT-04, LIT-05, LIT-06 ouvertes.
- Deux fondations ne tiennent pas ce que la doc promet : la protection de branche n'est
  pas activable sur ce dépôt privé (plan gratuit), et la CI n'a pas de base PostgreSQL
  pour les tests d'intégration. Voir la revue de sprint.

## Équipe d'agents

| Agent | Quand l'utiliser | Ne fait pas |
| --- | --- | --- |
| `architect` | choix de structure, schéma Prisma, ADR, arbitrage | code de fonctionnalité |
| `backend` | route handlers, services, migrations, RBAC, Zod | UI, styles |
| `frontend` | pages, composants, formulaires, états vides/erreur | migrations, logique métier |
| `reviewer` | relecture avant merge, sécurité, DoD | ne modifie aucun fichier |
| `devops` | Docker, CI, releases, sauvegardes, HTTPS | fonctionnalité métier |

Un seul agent par tâche simple. Pour tout le reste, appliquer l'arène ci-dessous.

## Battle arena (tâches non triviales)

Utiliser dès qu'il y a un choix réel : nouvel écran, algorithme, structure de données,
refonte d'un flux, migration délicate.

1. **Cadrer** : l'agent `architect` (ou soi-même) écrit 3 à 6 lignes de contraintes et de critères de réussite.
2. **Proposer** : lancer 2 à 3 sous-agents **en parallèle**, chacun avec la même demande mais une
   consigne d'approche différente (ex. « le plus simple », « le plus extensible », « mobile d'abord »).
3. **Juger** : un agent `reviewer` compare les propositions sur : respect de `CLAUDE.md`, sécurité,
   taille du diff, testabilité, cohérence avec l'existant.
4. **Garder** : choisir une proposition, récupérer ses fichiers, jeter les autres.
5. **Vérifier** : `npm test && npm run typecheck && npm run lint && npm run build`, puis PR.

Interdits : fusionner deux propositions à moitié, copier du code d'un agent sans l'avoir lu,
lancer une arène sur une tâche triviale (coût inutile).

### Arène UI (front-end)

- 10 variantes maximum, chacune dans `design/arena/vN/` (jamais dans `src/`), avec `NOTES.md`.
- Chaque variante charge une combinaison de skills différente (`frontend-design`, `ui-ux-pro-max`,
  `ui-styling`, `design-system`, `humanizer`, `webapp-testing`, `theme-factory`).
- Un agent juge note sur 60 : marque, UX, accessibilité, originalité, implémentabilité, extensibilité.
  Échec automatique : nouvelle dépendance, hex en dur, contraste AA raté, ARIA cassé.
- La variante gagnante est appliquée dans `src/`, les autres sont supprimées ; le style est figé
  dans `docs/DESIGN.md` (« Style de référence ») et suivi par toutes les pages suivantes.

## Règles de style imposées

- Lire `docs/DESIGN.md` avant tout travail front. Copier les recettes de l'écran de connexion.
- Icônes : `lucide-react` uniquement. Bibliothèques UI : aucune.
- Couleurs : tokens `navy`, `orange`, `grey`, `surface`, `line`. Jamais d'hex dans un composant.
- Texte blanc sur orange interdit (2,9:1). CTA = `bg-orange text-navy`.

## Passation

- Chaque agent rend : fichiers modifiés, décisions prises, ce qu'il n'a pas fait, risques.
- Un sous-agent ne commit ni ne push sans demande explicite.
- Un travail d'agent n'est « fini » qu'après vérification humaine ou `verification-before-completion`.
- Une nouvelle dépendance (ex. génération de QR pour LIT-20, export Excel/PDF pour LIT-24)
  se propose en PR avec sa justification ; elle ne s'ajoute pas en passant.

## Skills par agent

- `frontend` : `frontend-design`, `theme-factory`, `ui-ux-pro-max`, `webapp-testing`, `humanizer`.
- `backend` : `test-driven-development`, `systematic-debugging`, `verification-before-completion`.
- `devops` : `verification-before-completion`, `requesting-code-review`.
- `reviewer` : `requesting-code-review`, `receiving-code-review`, `humanizer` (lisibilité des commentaires).
- Tous : `litan-conventions`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
