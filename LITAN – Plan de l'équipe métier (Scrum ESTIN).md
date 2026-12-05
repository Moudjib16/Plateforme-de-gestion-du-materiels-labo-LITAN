# LITAN – Plan Scrum de l'équipe (gestion du matériel)

Nov 30, 2026 · @Abdelmoudjib

L'équipe 11 « LOTA GROUP » livre seule la plateforme de gestion du matériel du laboratoire LITAN décrite dans le cahier des charges, en Scrum, en quatre sprints d'une semaine (1er → 28 déc.) suivis d'une release les 29–30 déc. Échéance ferme : 31 décembre 2026.

## Aujourd'hui, lundi 30 novembre (Sprint 0 : démarrage)

Objectif du jour : que l'équipe soit prête à coder demain matin. Une réunion de 45 min ce soir réunit les cinq membres pour valider la stack, le backlog et le Sprint 1.

- [ ] **Mokrane (PO)** : relire le product backlog ci-dessous, ajuster les priorités, écrire l'objectif du Sprint 1
- [ ] **Islem (Scrum Master)** : créer le tableau GitHub Projects (À faire, En cours, En revue, Terminé), fixer l'heure du daily, convoquer la réunion de ce soir et le planning de demain
- [ ] **Kadache** : proposer la stack, créer le dépôt GitHub (branche main protégée, PR obligatoire) et un squelette back + front + base qui démarre
- [ ] **Abdelmoudjib** : créer une issue GitHub par story du Sprint 1 (étiquettes epic, priorité, points) et esquisser le modèle de données avec Kadache
- [ ] **Kara** : dessiner les premières maquettes (connexion, catalogue, formulaire matériel) sur papier ou Figma
- [ ] **Tous, ce soir** : réunion Sprint 0 : stack choisie, rôles confirmés, Sprint 1 accepté

## Équipe, rôles et stack

Tout le monde développe ; le PO et le Scrum Master gardent une charge plus légère pour leur rôle Scrum.

| Membre | Rôle Scrum | Domaine principal |
| --- | --- | --- |
| Mokrane Aichour | Product Owner | Priorités, tests d'acceptation, QR codes, sauvegardes |
| Islem Foudi | Scrum Master | Cérémonies, tableau GitHub, emprunts, demandes internes, notifications |
| Kadache Ahmed Rami | Développeur, référent technique | Dépôt, authentification et rôles, maintenance, journal, déploiement |
| Zerrougue Abdelmoudjib | Développeur | Modèle de données, matériel, recherche, historique, exports |
| Kara Mohamed Mortada | Développeur, référent UX | Maquettes, composants et stock, tableau de bord, interface mobile |

**Stack (à décider ce soir) :** le cahier des charges laisse le choix. Proposition : React pour l'interface, Django REST Framework ou Laravel pour l'API, PostgreSQL pour la base, Docker Compose pour lancer le tout. Prenez ce que l'équipe maîtrise déjà le mieux.

## Sprints, cérémonies et Definition of Done

Des sprints d'une semaine, du mardi au lundi, donnent quatre boucles de retour avant l'échéance.

| Sprint | Dates | Objectif |
| --- | --- | --- |
| Sprint 0 | 30 nov. | Équipe prête : stack, dépôt, backlog, tableau |
| Sprint 1 | 1er → 7 déc. | Se connecter selon son rôle et enregistrer du matériel |
| Sprint 2 | 8 → 14 déc. | Trouver un matériel, gérer le stock des composants, emprunter et rendre |
| Sprint 3 | 15 → 21 déc. | Maintenance, demandes internes, alertes de stock, QR codes, historique |
| Sprint 4 | 22 → 28 déc. | Tableau de bord, journal, exports, mobile, sauvegarde, déploiement HTTPS |
| Release | 29 → 30 déc. | Corrections, démo finale, rétrospective ; tout est sur GitHub le 30 au soir |

| Cérémonie | Quand | Durée | Anime |
| --- | --- | --- | --- |
| Sprint planning | Mardi matin : 1er, 8, 15, 22 déc. | 1 h | Islem ; Mokrane présente les stories |
| Daily scrum (fait hier, fera aujourd'hui, blocages) | Chaque jour, heure fixée par Islem | 15 min | Islem |
| Affinage du backlog | Vendredi : 4, 11, 18 déc. | 30 min | Mokrane |
| Sprint review (démo de ce qui marche) | Lundi : 7, 14, 21, 28 déc. | 30 min | Mokrane |
| Rétrospective | Lundi, juste après la review | 30 min | Islem |

**Definition of Done :** la story respecte ses critères d'acceptation (vérifiés par Mokrane), le code est relu et approuvé par un autre membre via Pull Request, les tests passent, la fonctionnalité marche sur Chrome, Firefox et Edge, l'interface est en français.

**Binômes de relecture :** Kadache ↔ Abdelmoudjib, Kara ↔ Islem, Mokrane relit les PR de chacun côté fonctionnel.

## Product backlog

26 stories et 5 tâches techniques couvrent tout le cahier des charges (sections 3 à 7). Priorité MoSCoW : M = Must, S = Should, C = Could. Points en Fibonacci (1, 2, 3, 5, 8) : environ 24 points par sprint pour l'équipe.

| ID | User story | Critères d'acceptation | Prio | Pts | Sprint | Responsable |
| --- | --- | --- | --- | --- | --- | --- |
| LIT-01 | En tant qu'utilisateur, je veux me connecter avec un identifiant et un mot de passe afin d'accéder à la plateforme | Mauvais mot de passe : message clair. 5 échecs : compte bloqué 15 min. Mots de passe hachés. Session fermée après 30 min d'inactivité. | M | 5 | S1 | Kadache |
| LIT-02 | En tant qu'administrateur, je veux créer, modifier et désactiver des comptes avec un rôle (administrateur, responsable d'équipe, membre permanent, membre associé, invité) afin de gérer les accès | Un compte désactivé ne peut plus se connecter. Un identifiant déjà pris est refusé. | M | 5 | S1 | Kadache |
| LIT-03 | En tant qu'administrateur, je veux que chaque rôle n'accède qu'à ses fonctions afin de protéger les données | Un invité consulte seulement le catalogue. Une URL interdite renvoie une erreur 403. Le menu n'affiche que les actions permises. | M | 3 | S1 | Kadache |
| LIT-04 | En tant qu'administrateur, je veux enregistrer un matériel (désignation, référence, catégorie, fournisseur, date d'acquisition, localisation, état, utilisateur actuel) afin de constituer l'inventaire | Champs obligatoires vérifiés. Référence en double refusée. Le matériel apparaît aussitôt dans le catalogue. | M | 5 | S1 | Abdelmoudjib |
| LIT-05 | En tant qu'administrateur, je veux modifier ou archiver un matériel afin de garder l'inventaire à jour | Un matériel archivé disparaît du catalogue mais reste dans l'historique. | M | 3 | S1 | Abdelmoudjib |
| LIT-06 | En tant qu'administrateur, je veux gérer les catégories, emplacements et fournisseurs afin de les choisir dans des listes | Une catégorie utilisée par un matériel ne peut pas être supprimée. | M | 3 | S1 | Islem |
| LIT-07 | En tant que membre, je veux rechercher et filtrer le matériel (texte, catégorie, état, localisation, disponibilité) afin de trouver vite ce qu'il me faut | Deux filtres combinés sur 200 matériels répondent en moins de 2 s. La recherche porte sur la désignation et la référence. | M | 3 | S2 | Abdelmoudjib |
| LIT-08 | En tant qu'administrateur, je veux tenir l'inventaire des composants (nom, type, quantité, emplacement, dates d'entrée et de sortie) afin de connaître le stock | Une entrée ou une sortie crée un mouvement daté. Une sortie supérieure au stock est refusée. | M | 5 | S2 | Kara |
| LIT-09 | En tant qu'administrateur, je veux que le stock se mette à jour seul lors des emprunts et des retours de composants afin d'éviter les erreurs de saisie | Emprunter 3 unités sur 10 laisse 7 ; le retour remet 10. | M | 5 | S2 | Kara |
| LIT-10 | En tant que membre, je veux demander l'emprunt d'un matériel pour une période afin de l'utiliser | Matériel déjà pris sur la période : demande impossible. La demande passe « en attente ». Un invité ne peut pas emprunter. | M | 5 | S2 | Islem |
| LIT-11 | En tant que responsable d'équipe, je veux valider ou refuser une demande d'emprunt afin de contrôler l'usage du matériel | Validation : le matériel passe « emprunté » et l'utilisateur actuel change. Refus : motif obligatoire, visible par le demandeur. | M | 3 | S2 | Islem |
| LIT-12 | En tant qu'administrateur, je veux enregistrer un retour afin de rendre le matériel disponible | L'état est saisi au retour ; s'il est « en panne », le matériel n'est pas remis à disposition. | M | 3 | S2 | Islem |
| LIT-13 | En tant que membre, je veux voir l'historique des mouvements et affectations d'un matériel afin de savoir qui l'a eu et quand | Liste du plus récent au plus ancien : date, action, personne. Non modifiable. | S | 3 | S3 | Abdelmoudjib |
| LIT-14 | En tant qu'administrateur, je veux affecter durablement un matériel à un membre ou une équipe afin de savoir qui en est responsable | L'affectation change l'utilisateur actuel et entre dans l'historique. Un matériel affecté n'est pas proposé à l'emprunt. | S | 3 | S3 | Abdelmoudjib |
| LIT-15 | En tant qu'administrateur, je veux une alerte quand un composant passe sous son seuil minimal afin de le réapprovisionner | Seuil 10, stock 11, sortie de 2 : alerte « stock faible » affichée. Seuil réglable par composant. | S | 3 | S3 | Kara |
| LIT-16 | En tant que membre, je veux signaler une panne ou une anomalie sur un matériel afin qu'il soit réparé | Description obligatoire, photo facultative. Le matériel passe « en panne ». | S | 3 | S3 | Kadache |
| LIT-17 | En tant qu'administrateur, je veux enregistrer les réparations et maintenances préventives afin de garder l'historique des interventions | Intervention : date, type, intervenant, coût facultatif, résultat. Clôturer une réparation remet le matériel « disponible ». | S | 5 | S3 | Kadache |
| LIT-18 | En tant que membre, je veux déclarer un besoin (nouveau matériel, réapprovisionnement) afin qu'il soit pris en compte | Type, justification et quantité obligatoires. Statut initial « en attente ». Je vois toutes mes demandes. | S | 3 | S3 | Islem |
| LIT-19 | En tant que responsable d'équipe, je veux faire passer une demande par « en attente → validée → en cours → livrée » afin d'en suivre l'avancement | Aucun saut d'étape possible. Chaque changement est daté et visible par le demandeur. | S | 3 | S3 | Islem |
| LIT-20 | En tant qu'administrateur, je veux imprimer une étiquette QR code par matériel afin de l'identifier ; scanner le QR ouvre sa fiche | L'étiquette contient le QR, la désignation et la référence. Le scan avec un téléphone ouvre la fiche après connexion. | S | 5 | S3 | Mokrane |
| LIT-21 | En tant qu'administrateur, je veux consulter le journal des accès et des actions afin d'assurer la traçabilité | Connexions, créations, modifications, emprunts et validations sont journalisés. Filtre par utilisateur, action, période. Non modifiable. | S | 3 | S4 | Kadache |
| LIT-22 | En tant qu'administrateur, je veux un tableau de bord (matériel par état, emprunts en cours, stocks faibles, demandes ouvertes, pannes) afin de piloter le labo | Chaque compteur ouvre la liste filtrée correspondante. | S | 5 | S4 | Kara |
| LIT-23 | En tant qu'administrateur, je veux planifier une maintenance préventive périodique afin d'éviter les pannes | Tous les N mois, une tâche de maintenance apparaît à l'échéance. | C | 3 | S4 | Kadache |
| LIT-24 | En tant qu'administrateur, je veux exporter l'inventaire et les historiques en Excel ou PDF afin de les transmettre | L'export reprend les filtres actifs. | C | 3 | S4 | Abdelmoudjib |
| LIT-25 | En tant que membre, je veux être prévenu par email d'une décision ou d'un retour en retard afin de réagir à temps | Email envoyé à chaque validation ou refus, et le lendemain de la date de retour dépassée. | C | 3 | S4 | Islem |
| LIT-26 | En tant qu'utilisateur, je veux choisir la langue de l'interface afin de l'utiliser en français ou en anglais | Tous les textes sont dans des fichiers de traduction ; le français est la langue par défaut. | C | 2 | S4 | Kara |

**Tâches techniques**

| ID | Tâche | Sprint | Responsable |
| --- | --- | --- | --- |
| TECH-01 | Dépôt GitHub, branche main protégée, squelette de projet lancé par Docker Compose | S0–S1 | Kadache |
| TECH-02 | Modèle de données (utilisateur, matériel, catégorie, composant, mouvement, emprunt, intervention, demande, journal) | S1 | Abdelmoudjib, Kadache |
| TECH-03 | Interface responsive (ordinateur et mobile), testée sur Chrome, Firefox et Edge | S4 | Kara |
| TECH-04 | Sauvegarde automatique quotidienne de la base, restauration testée une fois | S4 | Mokrane |
| TECH-05 | Déploiement sur l'intranet avec accès HTTPS | S4 → release | Kadache |

## Sprint backlogs : qui livre quoi

Chaque membre porte ses stories de bout en bout (base, API, écran, tests). Le PO peut déplacer une story au planning du mardi si le sprint précédent a pris du retard.

| Membre | Sprint 1 (1er–7 déc.) | Sprint 2 (8–14 déc.) | Sprint 3 (15–21 déc.) | Sprint 4 (22–28 déc.) | Release (29–30 déc.) |
| --- | --- | --- | --- | --- | --- |
| Kadache | TECH-01, LIT-01, LIT-02, LIT-03 | Aide aux emprunts et au stock, revue de code | LIT-16, LIT-17 | LIT-21, LIT-23, TECH-05 | Déploiement final |
| Abdelmoudjib | TECH-02, LIT-04, LIT-05 | LIT-07 | LIT-13, LIT-14 | LIT-24 | Corrections, documentation utilisateur |
| Kara | Maquettes de tous les écrans Must | LIT-08, LIT-09 | LIT-15 | LIT-22, LIT-26, TECH-03 | Corrections d'interface |
| Islem | LIT-06, animation Scrum | LIT-10, LIT-11, LIT-12 | LIT-18, LIT-19 | LIT-25 | Rétrospective finale |
| Mokrane | Tests d'acceptation, backlog | Tests d'acceptation | LIT-20 | TECH-04 | Préparer et présenter la démo |
| **Points** | 24 | 24 | 28 | 19 + techniques | — |

Si le temps manque en Sprint 4 (fêtes de fin d'année), on retire d'abord les Could (LIT-23 à LIT-26), jamais une Must.

## Écrans à maquetter

Kara dessine les écrans 1 à 7 en Sprint 1 (ils couvrent toutes les Must) ; les suivants sont dessinés au début du sprint qui les utilise.

| Écran | Stories | Sprint |
| --- | --- | --- |
| 1. Connexion | LIT-01 | S1 |
| 2. Gestion des comptes et rôles | LIT-02, LIT-03 | S1 |
| 3. Catalogue du matériel avec recherche et filtres | LIT-07 | S1 |
| 4. Formulaire matériel (ajout, modification, archivage) | LIT-04, LIT-05, LIT-06 | S1 |
| 5. Fiche matériel (détails, historique, boutons Emprunter, Signaler, QR) | LIT-13, LIT-16, LIT-20 | S1 |
| 6. Stock des composants (quantité, seuil, entrée et sortie) | LIT-08, LIT-09, LIT-15 | S1 |
| 7. Emprunts : demande (membre) et file de validation (responsable) | LIT-10, LIT-11, LIT-12 | S1 |
| 8. Maintenance : signalements et interventions | LIT-16, LIT-17 | S3 |
| 9. Demandes internes : formulaire et suivi | LIT-18, LIT-19 | S3 |
| 10. Tableau de bord et journal | LIT-21, LIT-22 | S4 |
