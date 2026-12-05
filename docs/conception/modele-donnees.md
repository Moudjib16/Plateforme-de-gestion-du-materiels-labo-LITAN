# Modèle de données

Modèle conceptuel de la plateforme de gestion du matériel du laboratoire LITAN (issue TECH-02).

Il ne dépend pas de la stack : les noms de classes et d'attributs, en `snake_case`, deviennent directement les tables et les colonnes. Les migrations seront écrites à partir de ce document une fois la stack choisie (DOC-01, TECH-01, puis TECH-06).

## Sommaire

1. [Vue d'ensemble](#vue-densemble)
2. [Comptes et équipes](#comptes-et-équipes)
3. [Inventaire du matériel](#inventaire-du-matériel)
4. [Stock des composants et emprunts](#stock-des-composants-et-emprunts)
5. [Maintenance](#maintenance)
6. [Demandes internes](#demandes-internes)
7. [Traçabilité](#traçabilité)
8. [Énumérations](#énumérations)
9. [Règles métier portées par le modèle](#règles-métier-portées-par-le-modèle)
10. [Index](#index)
11. [Points à valider](#points-à-valider)

## Vue d'ensemble

Toutes les classes et leurs relations. Les attributs sont détaillés par domaine dans les sections suivantes.

```mermaid
classDiagram
  direction LR

  Utilisateur "0..*" --> "0..1" Equipe : membre de
  Equipe "0..*" --> "1" Utilisateur : responsable

  Materiel "0..*" --> "1" Categorie
  Materiel "0..*" --> "1" Emplacement
  Materiel "0..*" --> "0..1" Fournisseur
  Materiel "0..*" --> "0..1" Utilisateur : utilisateur actuel
  Materiel "0..*" --> "0..1" Equipe : équipe actuelle
  Affectation "0..*" --> "1" Materiel
  Affectation "0..*" --> "0..1" Utilisateur
  Affectation "0..*" --> "0..1" Equipe
  HistoriqueMateriel "0..*" --> "1" Materiel

  Composant "0..*" --> "1" Emplacement
  MouvementStock "0..*" --> "1" Composant
  MouvementStock "0..*" --> "0..1" Emprunt
  Emprunt "0..*" --> "0..1" Materiel
  Emprunt "0..*" --> "0..1" Composant
  Emprunt "0..*" --> "1" Utilisateur : demandeur

  Signalement "0..*" --> "1" Materiel
  Intervention "0..*" --> "1" Materiel
  Intervention "0..*" --> "0..1" Signalement
  Intervention "0..*" --> "0..1" PlanMaintenance
  PlanMaintenance "0..*" --> "1" Materiel

  DemandeInterne "0..*" --> "1" Utilisateur : demandeur
  DemandeInterne "0..*" --> "0..1" Composant
  EtapeDemande "1..*" --> "1" DemandeInterne

  JournalAction "0..*" --> "0..1" Utilisateur
```

Par rapport à la liste de TECH-02 (utilisateur, matériel, catégorie, composant, mouvement, emprunt, intervention, demande, journal), le modèle ajoute :

| Classe ajoutée | Pourquoi |
| --- | --- |
| `Equipe` | Le rôle « responsable d'équipe » valide les emprunts de son équipe, et LIT-14 affecte du matériel à une équipe. |
| `Emplacement`, `Fournisseur` | LIT-06 demande de les gérer comme des listes, au même titre que les catégories. |
| `Affectation` | LIT-14 : affectation durable, avec un début et une fin, qui doit rester dans l'historique. |
| `HistoriqueMateriel` | LIT-13 : liste non modifiable des actions sur un matériel. |
| `Signalement` | LIT-16 : une panne signalée par un membre n'est pas encore une intervention. |
| `PlanMaintenance` | LIT-23 : maintenance préventive tous les N mois. |
| `EtapeDemande` | LIT-19 : chaque changement de statut d'une demande est daté et visible par le demandeur. |

## Comptes et équipes

Stories : LIT-01, LIT-02, LIT-03, LIT-26.

```mermaid
classDiagram
  direction LR

  class Utilisateur {
    +Int id
    +String identifiant
    +String nom
    +String prenom
    +String email
    +String mot_de_passe_hash
    +Role role
    +Int? equipe_id
    +Bool actif
    +String langue
    +Int tentatives_echouees
    +DateTime? bloque_jusqu_a
    +DateTime? derniere_connexion
    +DateTime cree_le
    +DateTime modifie_le
  }

  class Equipe {
    +Int id
    +String nom
    +Int responsable_id
    +DateTime cree_le
  }

  Utilisateur "0..*" --> "0..1" Equipe : membre de
  Equipe "0..*" --> "1" Utilisateur : responsable
```

- `identifiant` et `email` sont uniques.
- `langue` vaut `fr` par défaut (LIT-26).
- Un compte n'est jamais supprimé : on le désactive avec `actif = false`, pour garder les emprunts, l'historique et le journal qui le citent.

## Inventaire du matériel

Stories : LIT-04, LIT-05, LIT-06, LIT-07, LIT-13, LIT-14, LIT-20.

```mermaid
classDiagram
  direction LR

  class Materiel {
    +Int id
    +String designation
    +String reference
    +Text? description
    +Int categorie_id
    +Int? fournisseur_id
    +Date date_acquisition
    +Int emplacement_id
    +EtatMateriel etat
    +Int? utilisateur_actuel_id
    +Int? equipe_actuelle_id
    +Bool archive
    +DateTime? archive_le
    +DateTime cree_le
    +DateTime modifie_le
  }

  class Categorie {
    +Int id
    +String nom
    +Text? description
  }

  class Emplacement {
    +Int id
    +String nom
    +Text? description
  }

  class Fournisseur {
    +Int id
    +String nom
    +String? contact
    +String? telephone
    +String? email
  }

  class Affectation {
    +Int id
    +Int materiel_id
    +Int? utilisateur_id
    +Int? equipe_id
    +Date date_debut
    +Date? date_fin
    +Text? motif
    +Int cree_par_id
  }

  class HistoriqueMateriel {
    +Int id
    +Int materiel_id
    +DateTime date
    +ActionHistorique action
    +Int? utilisateur_id
    +Text? details
  }

  Materiel "0..*" --> "1" Categorie
  Materiel "0..*" --> "1" Emplacement
  Materiel "0..*" --> "0..1" Fournisseur
  Affectation "0..*" --> "1" Materiel
  HistoriqueMateriel "0..*" --> "1" Materiel
```

- `reference` est unique. `nom` est unique dans `Categorie` et dans `Emplacement`.
- `utilisateur_actuel_id` et `equipe_actuelle_id` donnent la réponse immédiate à « qui a ce matériel ? ». Ils sont mis à jour à chaque emprunt validé, retour et affectation, dans la même transaction que la ligne d'historique.
- Une `Affectation` vise soit un utilisateur, soit une équipe, jamais les deux. Elle est en cours tant que `date_fin` est vide ; il y en a au plus une en cours par matériel.
- Le QR code (LIT-20) n'est pas stocké : il encode l'URL de la fiche, `/materiels/{id}`, et il est généré à la demande.

## Stock des composants et emprunts

Stories : LIT-08, LIT-09, LIT-10, LIT-11, LIT-12, LIT-15, LIT-25.

```mermaid
classDiagram
  direction LR

  class Composant {
    +Int id
    +String nom
    +String type
    +Int quantite
    +Int seuil_minimal
    +Int emplacement_id
    +DateTime cree_le
  }

  class MouvementStock {
    +Int id
    +Int composant_id
    +TypeMouvement type
    +Int quantite
    +DateTime date
    +Int utilisateur_id
    +Int? emprunt_id
    +Text? commentaire
  }

  class Emprunt {
    +Int id
    +Int demandeur_id
    +Int? materiel_id
    +Int? composant_id
    +Int? quantite
    +Date date_debut
    +Date date_fin_prevue
    +Text? motif
    +StatutEmprunt statut
    +DateTime demande_le
    +Int? decideur_id
    +DateTime? decide_le
    +Text? motif_refus
    +DateTime? retourne_le
    +EtatRetour? etat_retour
    +DateTime? rappel_retard_envoye_le
  }

  MouvementStock "0..*" --> "1" Composant
  MouvementStock "0..*" --> "0..1" Emprunt
  Emprunt "0..*" --> "0..1" Composant
```

- `Composant.quantite` ne change jamais seule : chaque variation crée une ligne `MouvementStock` dans la même transaction. Les « dates d'entrée et de sortie » de LIT-08 sont les dates de ces mouvements.
- Un `Emprunt` porte soit sur un matériel, soit sur un composant (avec `quantite`), jamais les deux.
- Pour un composant, la validation de l'emprunt crée un mouvement `EMPRUNT`, et le retour un mouvement `RETOUR` (LIT-09).
- Un emprunt est en retard quand `statut = EN_COURS` et `date_fin_prevue` est passée. Ce n'est pas stocké ; `rappel_retard_envoye_le` évite d'envoyer deux fois l'email de LIT-25.

## Maintenance

Stories : LIT-16, LIT-17, LIT-23.

```mermaid
classDiagram
  direction LR

  class Signalement {
    +Int id
    +Int materiel_id
    +Int auteur_id
    +Text description
    +String? photo
    +StatutSignalement statut
    +DateTime cree_le
  }

  class Intervention {
    +Int id
    +Int materiel_id
    +Int? signalement_id
    +Int? plan_maintenance_id
    +TypeIntervention type
    +StatutIntervention statut
    +Date date_prevue
    +Date? date_debut
    +Date? date_fin
    +String? intervenant
    +Decimal? cout
    +Text? resultat
    +Int cree_par_id
  }

  class PlanMaintenance {
    +Int id
    +Int materiel_id
    +Int periodicite_mois
    +Date prochaine_echeance
    +Text description
    +Bool actif
  }

  Signalement "0..*" --> "1" Materiel
  Intervention "0..*" --> "1" Materiel
  Intervention "0..*" --> "0..1" Signalement
  Intervention "0..*" --> "0..1" PlanMaintenance
  PlanMaintenance "0..*" --> "1" Materiel
```

- `photo` contient le chemin du fichier enregistré sur le serveur, pas l'image elle-même.
- `intervenant` est un texte libre, car l'intervenant peut être externe au labo.
- À l'échéance d'un `PlanMaintenance`, une tâche quotidienne crée une `Intervention` de type `MAINTENANCE_PREVENTIVE` au statut `PLANIFIEE`, puis avance `prochaine_echeance` de `periodicite_mois` (LIT-23).

## Demandes internes

Stories : LIT-18, LIT-19.

```mermaid
classDiagram
  direction LR

  class DemandeInterne {
    +Int id
    +Int demandeur_id
    +TypeDemande type
    +String objet
    +Int? composant_id
    +Int quantite
    +Text justification
    +StatutDemande statut
    +DateTime cree_le
  }

  class EtapeDemande {
    +Int id
    +Int demande_id
    +StatutDemande? ancien_statut
    +StatutDemande nouveau_statut
    +DateTime date
    +Int auteur_id
    +Text? commentaire
  }

  EtapeDemande "1..*" --> "1" DemandeInterne
```

- `composant_id` est rempli pour un réapprovisionnement, vide pour un nouveau matériel (`objet` décrit alors ce qui est demandé).
- La création d'une demande crée sa première `EtapeDemande` (`ancien_statut` vide, `nouveau_statut = EN_ATTENTE`).

## Traçabilité

Story : LIT-21.

```mermaid
classDiagram
  direction LR

  class JournalAction {
    +Int id
    +DateTime date
    +Int? utilisateur_id
    +ActionJournal action
    +String? entite
    +Int? entite_id
    +Text? details
    +String? adresse_ip
  }

  JournalAction "0..*" --> "0..1" Utilisateur
```

- `utilisateur_id` est vide pour un échec de connexion avec un identifiant inconnu ; l'identifiant saisi va dans `details`.
- `entite` et `entite_id` désignent l'objet concerné, par exemple `materiel` et `12`.

## Énumérations

```mermaid
classDiagram
  direction LR

  class Role {
    <<enumeration>>
    ADMINISTRATEUR
    RESPONSABLE_EQUIPE
    MEMBRE_PERMANENT
    MEMBRE_ASSOCIE
    INVITE
  }

  class EtatMateriel {
    <<enumeration>>
    DISPONIBLE
    EMPRUNTE
    AFFECTE
    EN_PANNE
    EN_MAINTENANCE
  }

  class StatutEmprunt {
    <<enumeration>>
    EN_ATTENTE
    REFUSE
    EN_COURS
    RETOURNE
    ANNULE
  }

  class EtatRetour {
    <<enumeration>>
    FONCTIONNEL
    EN_PANNE
  }

  class TypeMouvement {
    <<enumeration>>
    ENTREE
    SORTIE
    EMPRUNT
    RETOUR
  }

  class StatutSignalement {
    <<enumeration>>
    OUVERT
    EN_TRAITEMENT
    CLOS
  }

  class TypeIntervention {
    <<enumeration>>
    REPARATION
    MAINTENANCE_PREVENTIVE
  }

  class StatutIntervention {
    <<enumeration>>
    PLANIFIEE
    EN_COURS
    CLOTUREE
  }

  class TypeDemande {
    <<enumeration>>
    NOUVEAU_MATERIEL
    REAPPROVISIONNEMENT
  }

  class StatutDemande {
    <<enumeration>>
    EN_ATTENTE
    VALIDEE
    EN_COURS
    LIVREE
    REFUSEE
  }

  class ActionHistorique {
    <<enumeration>>
    CREATION
    MODIFICATION
    ARCHIVAGE
    EMPRUNT
    RETOUR
    AFFECTATION
    FIN_AFFECTATION
    PANNE
    INTERVENTION
    REMISE_EN_SERVICE
  }

  class ActionJournal {
    <<enumeration>>
    CONNEXION
    ECHEC_CONNEXION
    DECONNEXION
    CREATION
    MODIFICATION
    ARCHIVAGE
    DEMANDE_EMPRUNT
    VALIDATION
    REFUS
    RETOUR
    EXPORT
  }
```

L'archivage n'est pas un état : un matériel archivé garde son dernier `etat` et porte `archive = true`.

## Règles métier portées par le modèle

| Règle | Story | Comment le modèle la porte |
| --- | --- | --- |
| Mots de passe hachés | LIT-01 | Seul `mot_de_passe_hash` est stocké (bcrypt ou Argon2). |
| 5 échecs : compte bloqué 15 min | LIT-01 | `tentatives_echouees` augmente à chaque échec ; au 5e, `bloque_jusqu_a = maintenant + 15 min`. Remis à 0 à la connexion réussie. |
| Identifiant déjà pris refusé | LIT-02 | Contrainte `UNIQUE` sur `utilisateur.identifiant`. |
| Compte désactivé ne se connecte plus | LIT-02 | `utilisateur.actif` vérifié à la connexion. |
| Référence en double refusée | LIT-04 | Contrainte `UNIQUE` sur `materiel.reference`. |
| Archivé : hors catalogue mais dans l'historique | LIT-05 | `archive = true`, jamais de suppression physique ; le catalogue filtre `archive = false`. |
| Catégorie utilisée non supprimable | LIT-06 | Clé étrangère `materiel.categorie_id` en `ON DELETE RESTRICT` (de même pour l'emplacement et le fournisseur). |
| Sortie supérieure au stock refusée | LIT-08 | Contrainte `CHECK (quantite >= 0)` sur `composant`, et vérification dans la transaction. |
| Chaque entrée ou sortie crée un mouvement daté | LIT-08 | `composant.quantite` n'est modifiée qu'avec une ligne `MouvementStock` dans la même transaction. |
| Stock mis à jour par les emprunts et retours | LIT-09 | Mouvements `EMPRUNT` et `RETOUR` liés à l'emprunt par `emprunt_id`. |
| Matériel déjà pris sur la période : demande impossible | LIT-10 | Refus si un emprunt `EN_COURS` du même matériel chevauche `[date_debut, date_fin_prevue]` ; contrôle refait à la validation. |
| Un invité ne peut pas emprunter | LIT-10 | Contrôle sur `utilisateur.role`. |
| Emprunt : matériel ou composant, pas les deux | LIT-10 | Contrainte `CHECK` : exactement un de `materiel_id`, `composant_id` est rempli ; `quantite` est obligatoire pour un composant. |
| Refus : motif obligatoire | LIT-11 | Contrainte `CHECK (statut <> 'REFUSE' OR motif_refus IS NOT NULL)`. |
| Validation : matériel emprunté, utilisateur actuel changé | LIT-11 | Une transaction : `emprunt.statut = EN_COURS`, `materiel.etat = EMPRUNTE`, `utilisateur_actuel_id`, ligne d'historique. |
| Retour en panne : pas remis à disposition | LIT-12 | `etat_retour = EN_PANNE` donne `materiel.etat = EN_PANNE`, sinon `DISPONIBLE`. |
| Historique non modifiable | LIT-13 | `historique_materiel` en ajout seul : aucune route de modification ni de suppression. |
| Matériel affecté non proposé à l'emprunt | LIT-14 | `etat = AFFECTE` est exclu des matériels empruntables. |
| Alerte stock faible | LIT-15 | Calculée : `quantite < seuil_minimal`. Seuil 10, stock 11, sortie de 2 : 9 < 10, alerte. |
| Signalement : matériel en panne | LIT-16 | La création d'un `Signalement` passe `materiel.etat` à `EN_PANNE`. |
| Clôture d'une réparation : matériel disponible | LIT-17 | `intervention.statut = CLOTUREE` passe `materiel.etat` à `DISPONIBLE`. |
| Aucun saut d'étape dans une demande | LIT-19 | Transitions permises : `EN_ATTENTE → VALIDEE → EN_COURS → LIVREE`, et `EN_ATTENTE → REFUSEE`. Chaque transition crée une `EtapeDemande`. |
| Journal non modifiable | LIT-21 | `journal_action` en ajout seul. |

## Index

En plus des clés primaires, des contraintes `UNIQUE` et des clés étrangères :

| Table | Colonnes | Pour |
| --- | --- | --- |
| `materiel` | `designation` | Recherche texte (LIT-07) |
| `materiel` | `categorie_id`, `etat`, `emplacement_id`, `archive` | Filtres du catalogue (LIT-07) |
| `emprunt` | `materiel_id`, `statut`, `date_debut`, `date_fin_prevue` | Contrôle de chevauchement (LIT-10), retards (LIT-25) |
| `historique_materiel` | `materiel_id`, `date` | Historique d'un matériel (LIT-13) |
| `mouvement_stock` | `composant_id`, `date` | Mouvements d'un composant (LIT-08) |
| `journal_action` | `utilisateur_id`, `action`, `date` | Filtres du journal (LIT-21) |

## Points à valider

Questions pour Mokrane (PO) avant les migrations :

1. **Composants consommables.** Une résistance utilisée ne revient pas. Faut-il les sortir du stock par un mouvement `SORTIE` plutôt que par un emprunt ? Le modèle permet les deux.
2. **Statut `REFUSEE` pour les demandes internes.** Le cahier des charges ne cite que « en attente → validée → en cours → livrée ». Le modèle ajoute le refus, sinon une demande rejetée reste en attente pour toujours.
3. **Qui valide un emprunt ?** Proposition : le responsable de l'équipe du demandeur, ou un administrateur.
4. **Matériel affecté à une équipe.** Les membres de cette équipe peuvent-ils l'utiliser sans passer par un emprunt ? Le modèle le suppose.
