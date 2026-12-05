# LİTAN — instructions projet

Plateforme de gestion du matériel du laboratoire LITAN (ESTIN), équipe LOTA GROUP.
Monolithe Next.js 16 (App Router) + PostgreSQL + Prisma + Auth.js v5 + Tailwind 4.

## Commandes

```bash
npm run dev            # http://localhost:3000
npm run db:migrate     # prisma migrate dev
npm run db:seed        # admin + données de démo
npm run db:generate    # prisma generate
npm test               # vitest
npm run typecheck      # next typegen && tsc --noEmit
npm run lint
npm run build
```

## Arborescence

```
src/app/          pages + route handlers (/api/**)
src/components/   primitives (ui/) et composants métier
src/lib/          prisma.ts, rbac.ts, errors.ts, audit.ts, services/, validation/
src/auth.ts       Auth.js v5 (Credentials, verrouillage 5 échecs / 15 min)
src/proxy.ts      garde de session (Next 16, ex-middleware)
prisma/           schema.prisma, migrations/, seed.ts
docs/             ARCHITECTURE, DATA-MODEL, API-CONVENTIONS, CONTRIBUTING, adr/
.claude/          agents, skill de conventions, commande /feature
public/brand/     identité visuelle (voir plus bas)
```

## Conventions

- Écritures métier via route handlers ; Server Actions réservées à `signIn`/`signOut`.
- Toute entrée passe par Zod ; toute route vérifie la session puis `src/lib/rbac.ts`.
- Transactions Prisma dès qu'une règle dépend d'un état lu (stock, chevauchement d'emprunt).
- Tests Vitest à côté du code (`*.test.ts`), un test par invariant métier.
- Commits : `type(LIT-xx): message`. Branche par story, PR obligatoire.
- Jamais de secret dans le dépôt : `.env` est ignoré, `.env.example` documente les variables.

## Marque — public/brand/

Tous les visuels sont des SVG vectoriels dessinés à la main : logo, wordmark, favicon, lockups, PNG d'export.
Source de vérité : `public/brand/README.md`. Ne jamais redessiner, ni ajouter de couleur.

**Palette (les seules autorisées)**

| Rôle | Hex | Usage |
| --- | --- | --- |
| Navy | `#243043` | Encre principale, texte, fond des blocs sombres |
| Orange | `#FD6D01` | Accent unique : boutons, liens actifs, badges, `A` du wordmark |
| Grey | `#565D66` | Texte secondaire et filets uniquement |

Tokens Tailwind dans `src/app/globals.css` : `--color-navy`, `--color-orange`, `--color-grey`,
`--color-surface`, `--color-line` → classes `text-navy`, `bg-orange`, `border-line`, etc.

**Règles**
- Le logo complet (`logo-horizontal.svg`) sur fond blanc ou presque blanc ; sur orange/photos, `mark-mono-white.svg`.
- Espace libre ≥ hauteur du goulot de la fiole ; taille mini marque 24 px, lockup horizontal 120 px.
- Ne pas déformer, faire tourner, recolorer. L'intérieur de la fiole est transparent (il prend le fond).
- Favicon : `src/app/icon.svg` (copie de `public/brand/favicon.svg`), `src/app/apple-icon.png`.

## Coordination

- Agents : `architect`, `backend`, `frontend`, `reviewer`, `devops` (`.claude/agents/`).
- Skill projet : `litan-conventions` ; pipeline story : `/feature LIT-xx`.
- Docs de référence : `docs/ARCHITECTURE.md`, `docs/DATA-MODEL.md`, `docs/API-CONVENTIONS.md`.
