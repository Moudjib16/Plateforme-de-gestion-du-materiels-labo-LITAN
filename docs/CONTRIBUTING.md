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
main                              PR obligatoire, CI verte
feat/LIT-04-enregistrer-materiel  une story = une branche
fix/LIT-11-motif-de-refus         correctif ciblé
docs/DOC-05-regles-contribution   documentation
chore/ci                          outillage, dépendances
```

**Protection de branche : non activable sur ce dépôt.** GitHub refuse la protection et les
rulesets sur un dépôt privé au plan gratuit (`403 : Upgrade to GitHub Pro or make this
repository public`). La règle « jamais de commit direct sur `main` » reste donc une
convention d'équipe, pas un contrôle technique. Trois façons de la rendre réelle, à trancher
par le référent technique : rendre le dépôt public, passer le dépôt en GitHub Pro, ou
ajouter un workflow qui échoue sur un push direct :

```yaml
on: push
jobs:
  no-direct-push:
    if: github.ref == 'refs/heads/main' && github.event.created == false
    runs-on: ubuntu-latest
    steps:
      - run: echo "::error::Push direct sur main refusé, ouvrir une PR." && exit 1
```

Tant que ce n'est pas tranché, la relecture de binôme reste le seul garde-fou : aucune PR
ne se merge sans une approbation.

Nom : `type/<ID>-<slug-court>`, où `<ID>` est l'ID de l'issue : `LIT-xx` pour une user story, `DOC-xx` pour la documentation, `TECH-xx` pour une tâche technique. Le nom reprend toujours cet ID et un slug lisible, par exemple `feat/LIT-04-enregistrer-materiel` ou `docs/DOC-05-regles-contribution`. Une branche par issue, créée depuis `main` à jour, et qui vit au plus la durée du sprint. Jamais de commit direct sur `main`.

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

Titre : `<ID> · résumé court`, par exemple `LIT-04 · enregistrer un matériel` ou `DOC-05 · règles de contribution`. Il commence par l'ID de l'issue. Corps : ce qui change, comment tester, captures si UI, `Closes #xx` pour fermer l'issue à la fusion.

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

## Suivi du tableau

Le tableau GitHub Projects a quatre colonnes : À faire, En cours, En revue, Terminé. Une carte se déplace au moment de l'événement, pas avant.

| Événement | Colonne |
| --- | --- |
| Ouverture de la branche | En cours |
| Ouverture de la PR | En revue |
| Fusion de la PR | Terminé |

Une PR fermée sans fusion remet la carte En cours, ou À faire si le travail est abandonné.

## Modèles GitHub

- Issue : `User story` (`.github/ISSUE_TEMPLATE/user-story.yml`), `Tâche technique` (`.github/ISSUE_TEMPLATE/tache-technique.yml`) pour les tâches DOC-xx et TECH-xx, ou `Bug` (`.github/ISSUE_TEMPLATE/bug.yml`). Pour une story, les champs story, critères d'acceptation, priorité, points, sprint et responsable sont obligatoires.
- PR : le modèle `.github/pull_request_template.md` contient la checklist de la Definition of Done. Une PR qui ne la remplit pas n'est pas relue.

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
- Les variables attendues sont listées dans `.env.example` : base, Auth.js, seed, SMTP et jeton du cron LIT-25.
- Un secret qui fuit → rotation immédiate et mention dans le daily.

## Qualité

- `npm run lint` avant chaque commit poussé.
- Test service obligatoire pour toute règle métier (stock, chevauchement d'emprunt, transitions). Un test qui échoue sans le correctif, c'est tout.
- Pas de `any` non justifié, pas de `// @ts-ignore` sans commentaire.
- Pas de nouvelle dépendance sans accord du référent technique — la stack est figée par l'ADR 001.
