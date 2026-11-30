---
description: Pipeline complet pour livrer une story LIT-xx (backend → frontend → tests → revue → PR)
argument-hint: LIT-xx
---

Story : $ARGUMENTS (voir le plan Scrum à la racine pour ses critères d'acceptation).

1. **Cadrage** — lire les critères d'acceptation. Si le schéma Prisma change, déléguer à l'agent `architect` (ADR + migration) avant de coder.
2. **Back-end** — agent `backend` : services dans `src/lib/services/`, routes dans `src/app/api/`, Zod, RBAC (`src/lib/rbac.ts`), audit dans la transaction.
3. **Front-end** — agent `frontend` : écran correspondant, français, accessible, mobile-first, branché sur les route handlers.
4. **Tests** — un test Vitest qui échoue si l'invariant de la story casse ; `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
5. **Revue** — agent `reviewer` sur le diff complet. Corriger tout [BLOQUANT].
6. **PR** — branche `feat/LIT-xx-slug`, titre `LIT-xx · résumé`, `Closes #<numéro>`, checklist du template.

Ne pas commit ni push sans demande explicite de l'utilisateur.
