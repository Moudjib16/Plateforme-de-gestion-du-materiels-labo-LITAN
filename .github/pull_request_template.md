## Story

Closes #<!-- numéro de l'issue (LIT-xx, DOC-xx ou TECH-xx) -->

## Changement

<!-- 1 à 3 phrases : ce qui change et pourquoi -->

## Definition of Done

- [ ] Critères d'acceptation de la story vérifiés par Mokrane (Product Owner)
- [ ] `npm test`, `npm run typecheck`, `npm run lint` et `npm run build` passent
- [ ] La CI `verify` est verte
- [ ] Fonctionne sur Chrome, Firefox et Edge
- [ ] Interface en français, responsive (mobile et ordinateur)
- [ ] Contrôle d'autorisation présent sur chaque nouvelle route (`src/lib/rbac.ts`)
- [ ] Migration Prisma incluse si le schéma change (+ `docs/DATA-MODEL.md` à jour)
- [ ] `.env.example` à jour si nouvelle variable
- [ ] Documentation (`docs/`) à jour si un contrat change
- [ ] PR relue et approuvée par un autre membre (binôme ci-dessous)

## Relecture

Binômes : Kadache ↔ Abdelmoudjib · Kara ↔ Islem · Mokrane (fonctionnel).
