# Contribuer — LITAN

## Mise en route

```bash
cp .env.example .env        # puis remplir les valeurs locales
docker compose up -d db     # PostgreSQL sur localhost:5432
npm install
npx prisma migrate dev      # applique les migrations + génère le client
npx prisma db seed          # compte admin (mot de passe via SEED_ADMIN_PASSWORD)
npm run dev                 # http://localhost:3000
```

Compte créé par le seed : `admin` / mot de passe lu dans `SEED_ADMIN_PASSWORD` (jamais commité).

Arrêt : `docker compose down`. Remise à zéro de la base : `docker compose down -v && docker compose up -d db && npx prisma migrate dev`.

## Branches

```
main                     protégée, PR obligatoire, CI verte
feat/LIT-07-search       une story = une branche
fix/LIT-11-reject-motive correctif ciblé
chore/ci                 outillage, docs, dépendances
```

Nom : `type/LIT-<numéro>-<slug-court>`. Jamais de commit direct sur `main`. Une branche vit au plus la durée du sprint.

## Commits

Conventional Commits, en français ou anglais, impératif :

```
feat(LIT-04): ajouter le formulaire de création de matériel
fix(LIT-11): exiger un motif lors du refus d'emprunt
docs(TECH-02): décrire les transitions d'emprunt
chore: ajouter le workflow CI
```

Le numéro de story dans le scope permet de relier commit ↔ issue ↔ sprint. Un commit = un changement cohérent ; pas de « wip », pas de « fix », pas de merge commit dans une branche feature (rebase sur `main` avant PR).

## Pull request

Titre : `LIT-xx · résumé court`. Corps : ce qui change, comment tester, captures si UI, `Closes #xx`.

Checklist (Definition of Done, cf. plan Scrum) :

- [ ] Les critères d'acceptation de la story sont couverts
- [ ] Tests unitaires du service ajoutés ou mis à jour
- [ ] `npm run lint` et `npm run test` passent en local
- [ ] La CI est verte
- [ ] Testé sur Chrome, Firefox et Edge
- [ ] Interface en français, textes dans les fichiers i18n
- [ ] Aucune URL protégée accessible sans le rôle requis (vérifié à la main)
- [ ] Une PR relue et approuvée par le binôme
- [ ] Captures d'écran jointes pour tout changement visuel
- [ ] La documentation (`docs/`) est à jour si le contrat change

## Relecture

| Auteur | Relecteur |
| --- | --- |
| Kadache | Abdelmoudjib |
| Abdelmoudjib | Kadache |
| Kara | Islem |
| Islem | Kara |
| Mokrane | Un développeur (fonctionnel) |

Le relecteur vérifie en priorité : contrôle RBAC serveur, validation Zod, transaction autour des règles d'état, absence de secret en dur, cohérence avec `API-CONVENTIONS.md`. Mokrane relit côté fonctionnel (critères d'acceptation).

## Migrations Prisma

1. Modifier `prisma/schema.prisma`.
2. `npx prisma migrate dev --name <slug>` (génère le SQL **et** l'applique en local).
3. Commit du `schema.prisma` **et** du dossier `prisma/migrations/<timestamp>_<slug>/`.
4. Mettre `docs/DATA-MODEL.md` à jour dans la même PR.
5. Jamais de `prisma db push` sur une branche qui part en PR ; jamais éditer une migration déjà mergeée.
6. Migration destructive (colonne supprimée, type changé) : annoncée dans la PR et appliquée hors heures de sprint review.

## Secrets et configuration

- `.env` n'est jamais commité ; `.env.example` documente chaque variable avec une valeur factice.
- `DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`, `SEED_ADMIN_PASSWORD` sont les seules variables attendues.
- Un secret qui fuit → rotation immédiate et mention dans le daily.

## Qualité

- `npm run lint` avant chaque commit poussé.
- Test service obligatoire pour toute règle métier (stock, chevauchement d'emprunt, transitions). Un test qui échoue sans le correctif, c'est tout.
- Pas de `any` non justifié, pas de `// @ts-ignore` sans commentaire.
- Pas de nouvelle dépendance sans accord du référent technique — la stack est figée par l'ADR 001.
