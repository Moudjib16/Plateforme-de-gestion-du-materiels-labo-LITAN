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
