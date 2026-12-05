---
name: litan-conventions
description: Conventions du projet LITAN (plateforme de gestion du matériel du laboratoire, équipe LOTA GROUP, Scrum ESTIN). À charger avant d'écrire ou de relire du code : stack, arborescence, nommage, rôles RBAC, branches et commits, Definition of Done, et où trouver chaque document.
---

# Conventions LITAN

## Stack
Next.js (App Router) + TypeScript · Prisma + PostgreSQL · Auth.js v5 (identifiants) · Tailwind CSS · Docker Compose · GitHub Actions.

## Arborescence
```
src/app/            routes et pages (App Router) : login, catalogue, materiel, composants, emprunts, maintenance, demandes, journal, tableau-de-bord
src/app/api/        route handlers (/api/<resource>)
src/components/ui/  primitives réutilisables (bouton, champ, tableau, badge)
src/components/     composants métier (cartes, formulaires, filtres)
src/lib/            logique métier : prisma, rbac, errors, services/, validation/ (Zod)
src/auth.ts         configuration Auth.js v5
src/proxy.ts        garde de session (Next 16, ex-middleware)
prisma/             schema.prisma, migrations, seed.ts
docs/               ARCHITECTURE, DATA-MODEL, API-CONVENTIONS, CONTRIBUTING, adr/
tests Vitest :      à côté des fichiers (`src/lib/rbac.test.ts`)
```

## Nommage
- Composants React : `PascalCase.tsx` ; fonctions et hooks : `camelCase`.
- Routes : kebab-case français (`/materiel`, `/tableau-de-bord`).
- Entités Prisma : `PascalCase` singulier en anglais (`Equipment`, `Loan`, `StockMovement`) ; libellés français uniquement dans l'UI.
- Variables d'environnement : `SCREAMING_SNAKE_CASE`, documentées dans `.env.example`.

## Rôles RBAC (valeurs Prisma)
`ADMIN`, `TEAM_LEAD`, `MEMBER`, `ASSOCIATE`, `GUEST`
- ADMIN : tout.
- TEAM_LEAD : valider/refuser les emprunts, suivre les demandes.
- MEMBER / ASSOCIATE : consulter, demander un emprunt, signaler une panne, déclarer un besoin.
- GUEST : consulter le catalogue uniquement.

La matrice vit dans `src/lib/rbac.ts` ; toute vérification serveur passe par elle.

## Marque

`public/brand/` est la source de vérité (voir son README et `CLAUDE.md`).
Palette : navy `#243043`, orange `#FD6D01`, gris `#565D66` — tokens Tailwind `text-navy`, `bg-orange`, `text-grey`, `border-line`, `bg-surface`. Aucune autre couleur.
Logo par défaut : `public/brand/logo-horizontal.svg` (mark seul : `mark.svg`, version mono sur fond sombre : `mark-mono-white.svg`). Ne pas recolorer, déformer ou espacer à moins de la hauteur du goulot de la fiole. Favicon : `src/app/icon.svg`.

## Git
- Branches : `feat/LIT-xx-description`, `fix/LIT-xx-description`, `docs/…`, `chore/…`.
- Commits : `type(LIT-xx): message` (`feat`, `fix`, `docs`, `test`, `chore`, `refactor`).
- `main` protégée : PR obligatoire, CI verte, une approbation d'un autre membre.
- Binômes de relecture : Kadache ↔ Abdelmoudjib, Kara ↔ Islem, Mokrane relit côté fonctionnel.

## Definition of Done
Critères d'acceptation vérifiés · PR relue et approuvée · lint, `tsc --noEmit` et tests verts · fonctionne sur Chrome, Firefox et Edge · interface en français · responsive (mobile et ordinateur).

## Documents
`docs/ARCHITECTURE.md` · `docs/DATA-MODEL.md` · `docs/API-CONVENTIONS.md` · `docs/CONTRIBUTING.md` · `docs/adr/` · plan Scrum à la racine.

## Skills complémentaires
- `ui-ux-pro-max` / `ui-styling` : direction visuelle, composants, accessibilité.
- `ponytail` : plus petit diff qui fonctionne, pas d'abstraction sans deuxième usage.
- `code-review` / `security-review` : avant merge.

## Rappel invariants métier
Stock jamais négatif · un matériel emprunté n'est pas redeemandable sur une période qui chevauche · compte désactivé non connectable · historique et journal non modifiables · matériel « en panne » non remis à disposition.
