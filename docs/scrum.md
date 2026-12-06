# Scrum — LITAN

Comment l'équipe **LOTA GROUP** travaille sur la plateforme de gestion du matériel du laboratoire LITAN : rôles, calendrier, cérémonies et Definition of Done. Ce document fixe les points pratiques du quotidien ; le plan complet reste à la racine du dépôt (`LITAN – Plan de l'équipe métier (Scrum ESTIN).md`).

## Équipe et rôles

Tout le monde développe. Le Product Owner et le Scrum Master gardent une charge plus légère pour tenir leur rôle.

| Membre | Rôle Scrum | Domaine principal |
| --- | --- | --- |
| Mokrane Aichour | Product Owner | priorités, tests d'acceptation, QR codes, sauvegardes |
| Islem Foudi | Scrum Master | cérémonies, tableau GitHub, emprunts, demandes internes, notifications |
| Kadache Ahmed Rami | Développeur, référent technique | dépôt, authentification et rôles, maintenance, journal, déploiement |
| Zerrougue Abdelmoudjib | Développeur | modèle de données, matériel, recherche, historique, exports |
| Kara Mohamed Mortada | Développeur, référent UX | maquettes, composants et stock, tableau de bord, interface mobile |

- Le **Product Owner** porte le backlog, les priorités et les tests d'acceptation. Il présente les stories au sprint planning.
- Le **Scrum Master** anime les cérémonies, tient le tableau et lève les blocages.
- Le **référent technique** tranche la stack et la structure, et relit les changements sensibles (schéma, sécurité, CI).
- Le **référent UX** fige le style de référence et vérifie l'accessibilité et le rendu mobile.

## Calendrier

| Sprint | Dates | Objectif |
| --- | --- | --- |
| Sprint 0 | lundi 30 novembre 2026 | équipe prête : stack, dépôt, backlog, tableau |
| Sprint 1 | 1er → 7 décembre 2026 | se connecter selon son rôle et enregistrer du matériel |
| Sprint 2 | 8 → 14 décembre 2026 | trouver un matériel, gérer le stock, emprunter et rendre |
| Sprint 3 | 15 → 21 décembre 2026 | maintenance, demandes internes, alertes de stock, QR codes, historique |
| Sprint 4 | 22 → 28 décembre 2026 | tableau de bord, journal, exports, mobile, sauvegarde, déploiement HTTPS |
| Release | 29 → 30 décembre 2026 | corrections, démo finale, rétrospective |

Le Sprint 0 tient en une journée, comme dans le plan. Le milestone GitHub « Sprint 0 » regroupe les tâches de mise en place (DOC-xx, TECH-xx) et a pour échéance le 6 décembre : ces tâches se terminent en parallèle du Sprint 1, sans décaler son calendrier.

Échéance ferme : **31 décembre 2026**. Si le temps manque, on retire d'abord les stories Could, jamais une Must.

## Cérémonies

| Cérémonie | Quand | Durée | Anime |
| --- | --- | --- | --- |
| Sprint planning | mardi matin : 1er, 8, 15 et 22 décembre | 1 h | Islem ; Mokrane présente les stories |
| Daily scrum | chaque jour de sprint, à **09h00** | 15 min | Islem |
| Affinage du backlog | vendredi : 4, 11 et 18 décembre | 30 min | Mokrane |
| Sprint review | lundi : 7, 14, 21 et 28 décembre | 30 min | Mokrane |
| Rétrospective | lundi, juste après la review | 30 min | Islem |

### Daily

Le daily se tient à **09h00**, en 15 minutes. Chacun répond à trois questions : ce qui a été fait, ce qui sera fait, ce qui bloque. Le Scrum Master note les blocages et les traite après la réunion, avec la personne concernée.

Il se tient même quand un membre est absent : les autres avancent et le compte rendu est partagé dans la journée.

## Definition of Done

Une story est terminée quand :

- [ ] ses critères d'acceptation sont vérifiés par Mokrane (Product Owner) ;
- [ ] la PR est relue et approuvée par un autre membre ;
- [ ] `npm test`, `npm run typecheck`, `npm run lint` et `npm run build` passent ;
- [ ] la CI `verify` est verte ;
- [ ] l'écran fonctionne sur Chrome, Firefox et Edge ;
- [ ] l'interface est en français et responsive (mobile 375 px et ordinateur) ;
- [ ] la documentation est à jour si un contrat change.

La checklist de PR (`.github/pull_request_template.md`) reprend ces points. Une story qui ne les remplit pas reste En revue.

## Relecture

| Auteur | Relecteur |
| --- | --- |
| Kadache | Abdelmoudjib |
| Abdelmoudjib | Kadache |
| Kara | Islem |
| Islem | Kara |
| Mokrane | un développeur (fonctionnel) |

Le relecteur vérifie en priorité le contrôle RBAC côté serveur, la validation Zod, la transaction autour des règles d'état et l'absence de secret en dur. Mokrane relit le fonctionnel, critères d'acceptation en main.

## Suivi du travail

- Une story = une branche = une PR. Le détail des branches et des commits est dans [`CONTRIBUTING.md`](CONTRIBUTING.md).
- Le tableau GitHub Projects a quatre colonnes : À faire, En cours, En revue, Terminé.
- La carte passe En cours à l'ouverture de la branche, En revue à l'ouverture de la PR, Terminé à la fusion.
- Une PR fermée sans fusion remet la carte En cours, ou À faire si le travail est abandonné.
