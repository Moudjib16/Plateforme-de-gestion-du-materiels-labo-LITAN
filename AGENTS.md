# Agents — politique LİTAN

Ce fichier décrit comment le travail est réparti entre agents et comment on arbitre.
`CLAUDE.md` contient les règles de code ; ce fichier contient les règles de collaboration.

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

## Passation

- Chaque agent rend : fichiers modifiés, décisions prises, ce qu'il n'a pas fait, risques.
- Un sous-agent ne commit ni ne push sans demande explicite.
- Un travail d'agent n'est « fini » qu'après vérification humaine ou `verification-before-completion`.

## Skills par agent

- `frontend` : `frontend-design`, `theme-factory`, `ui-ux-pro-max`, `webapp-testing`, `humanizer`.
- `backend` : `test-driven-development`, `systematic-debugging`, `verification-before-completion`.
- `devops` : `verification-before-completion`, `requesting-code-review`.
- `reviewer` : `requesting-code-review`, `receiving-code-review`, `humanizer` (lisibilité des commentaires).
- Tous : `litan-conventions`.
