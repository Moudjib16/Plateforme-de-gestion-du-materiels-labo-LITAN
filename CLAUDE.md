# LİTAN — instructions projet

Plateforme de gestion du matériel du laboratoire LITAN (ESTIN), équipe LOTA GROUP.
Monolithe Next.js 16 (App Router) + PostgreSQL + Prisma + Auth.js v5 + Tailwind 4.

## Commandes

```bash
npm run dev            # http://localhost:3000
npm run db:migrate     # prisma migrate dev
npm run db:seed        # comptes + données de démo
npm run db:generate    # prisma generate
npm test               # vitest
npm run typecheck      # next typegen && tsc --noEmit
npm run lint
npm run build
```

## Architecture — règles non négociables

- Monolithe Next.js : pages et API dans la même app. Pas de second service.
- `src/app/` = routage et UI. `src/lib/` = logique métier. `prisma/` = schéma.
- Écritures métier via route handlers ; Server Actions réservées à `signIn`/`signOut`.
- Toute entrée passe par Zod (`src/lib/validation/`), tout refus d'accès par `src/lib/rbac.ts`.
- Toute écriture dépendant d'un état lu passe par `prisma.$transaction`.
- Toute écriture métier appelle `audit(tx, …)` dans la même transaction.
- Une seule source de vérité par règle : ne jamais dupliquer une vérification dans les handlers.
- Pas d'abstraction sans deuxième usage réel (ponytail). Pas de dépendance sans justification.

## Design et marque — règles non négociables

- Palette unique : navy `#243043`, orange `#FD6D01`, gris `#565D66` (tokens Tailwind `text-navy`, `bg-orange`, `text-grey`, `border-line`, `bg-surface`). Aucune autre couleur.
- Logos : `public/brand/` (`logo-horizontal.svg` par défaut, `mark.svg` seul, `mark-mono-white.svg` sur fond sombre). Jamais redessiner, recolorer ou déformer.
- UI en français, accessible (labels, focus visible, contraste AA), mobile d'abord (375 px).
- Chaque écran traite les états vide, chargement et erreur.
- Design system complet (palette, typographie, composants, états, dark mode, équipe design) : `docs/DESIGN.md`.
- **Style de référence obligatoire** : l'écran de connexion (`src/app/login/`) — en-tête logo + filet, carte `rounded-xl border-line`, champs `h-11 border-grey`, un seul CTA `bg-orange text-navy`, erreurs inline `text-navy`, pied `font-mono`. Toute nouvelle page reprend ce cadre.
- **Icônes** : `lucide-react` uniquement (16-20 px, `aria-hidden` si le bouton a un `aria-label`). Aucune autre bibliothèque d'icônes.
- **Bibliothèques UI** : aucune (pas de shadcn, MUI, Chakra). Tailwind v4 + tokens uniquement.
- Refonte ou nouvel écran : arène de variantes décrite dans `AGENTS.md`, jamais une maquette unique.

## Compétences à charger

Avant d'écrire du code, charger selon la tâche :

| Tâche | Skills |
| --- | --- |
| Tout travail sur ce dépôt | `litan-conventions` |
| Front-end, UI, composants | `frontend-design`, `theme-factory`, et les skills UI/UX globaux (`ui-ux-pro-max`, `ui-styling`, `design-system`) |
| Texte visible, messages, doc | `humanizer` — écrire sans tics d'IA, phrases simples |
| Nouvelle fonctionnalité | `brainstorming`, `writing-plans`, puis `test-driven-development` |
| Bug, test rouge | `systematic-debugging`, `verification-before-completion` |
| Avant de livrer | `requesting-code-review`, `receiving-code-review`, `verification-before-completion` |
| Test d'UI dans un navigateur | `webapp-testing` (Playwright) |
| Exports LIT-24 | `xlsx` (Excel), `pdf` |
| Nouvelle skill | `skill-creator` |

Les skills externes vivent dans `.claude/skills/` et viennent de `anthropics/skills` et `obra/superpowers`
(voir `.claude/skills/THIRD_PARTY_NOTICES.md`). Ne pas les modifier sur place : créer une surcharge locale.

## Agents et battle arena

Politique complète dans `AGENTS.md`. En résumé :

- Tâche simple : un agent (`frontend`, `backend` ou `devops`).
- Tâche non triviale : lancer 2 à 3 sous-agents en parallèle sur la même demande
  (approches différentes), puis un agent `reviewer` (ou l'architecte) arbitre et on garde la meilleure.
- `architect` tranche les choix de structure et de schéma ; `reviewer` relit avant merge.
- Ne jamais fusionner le travail d'un sous-agent sans l'avoir relu.

## Qualité — avant chaque commit et push

```bash
npm test && npm run typecheck && npm run lint && npm run build
```

- Rien ne se commit avec une de ces commandes rouge.
- Une PR ne se merge que si la CI `verify` est verte et qu'un autre membre l'a approuvée.
- Un test par invariant métier (stock jamais négatif, pas de chevauchement d'emprunt, 403 par rôle).
- Commits : `type(LIT-xx): message`. Une story = une branche = une PR.

## Marque — fichiers

`public/brand/README.md` est la source de vérité (SVG, PNG, règles d'espacement).
Favicon : `src/app/icon.svg`, `src/app/apple-icon.png`.

## Coordination

- Agents : `.claude/agents/` (`architect`, `backend`, `frontend`, `reviewer`, `devops`).
- Pipeline story : `/feature LIT-xx`.
- Workflow DevOps et releases : `docs/DEVOPS.md`.
- Sécurité : `docs/SECURITY.md`.
