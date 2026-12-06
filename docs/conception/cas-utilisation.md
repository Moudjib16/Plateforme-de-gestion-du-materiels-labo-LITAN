# Diagramme de cas d'utilisation

Cas d'utilisation de la plateforme LITAN, dérivés des 26 user stories (LIT-01 à LIT-26) et du contrôle d'accès par rôle défini dans [roles-permissions.md](roles-permissions.md) (DOC-02).

Sources : issue #35 (DOC-03), backlog LIT-01…LIT-26, décision RBAC DOC-02.

## Acteurs

| Acteur | Code rôle | Définition |
|--------|-----------|------------|
| Administrateur | `ADMIN` | Accès complet. |
| Responsable d'équipe | `TEAM_LEAD` | Valide/refuse les emprunts et suit les demandes de son équipe. |
| Membre permanent | `MEMBER` | Catalogue, emprunts, pannes, besoins, historique, notifications. |
| Membre associé | `ASSOCIATE` | Mêmes droits opérationnels que MEMBER. |
| Invité | `GUEST` | Catalogue, recherche, fiche via QR ; pas d'historique. |

## Diagramme

```mermaid
flowchart LR
  subgraph Acteurs["Les 5 acteurs"]
    direction TB
    ADMIN([Administrateur])
    LEAD([Responsable d'équipe])
    MEMBER([Membre permanent])
    ASSOC([Membre associé])
    GUEST([Invité])
  end

  subgraph Transverse["Cas transverses — tous les acteurs"]
    direction TB
    UC01["LIT-01 · Se connecter"]
    UC03["LIT-03 · Accéder selon son rôle"]
    UC07["LIT-07 · Rechercher et filtrer le matériel"]
    UC26["LIT-26 · Choisir la langue"]
  end

  subgraph Admin["Cas de l'administrateur"]
    direction TB
    UC02["LIT-02 · Gérer les comptes et rôles"]
    UC04["LIT-04 · Enregistrer un matériel"]
    UC05["LIT-05 · Modifier ou archiver un matériel"]
    UC06["LIT-06 · Gérer les référentiels"]
    UC08["LIT-08 · Tenir l'inventaire des composants"]
    UC09["LIT-09 · Mettre à jour le stock (système)"]
    UC12["LIT-12 · Enregistrer un retour"]
    UC14["LIT-14 · Affecter durablement un matériel"]
    UC15["LIT-15 · Alerter sur le stock faible"]
    UC17["LIT-17 · Enregistrer les interventions"]
    UC20["LIT-20 · Étiquette QR (impression / scan)"]
    UC21["LIT-21 · Consulter le journal"]
    UC22["LIT-22 · Consulter le tableau de bord"]
    UC23["LIT-23 · Planifier une maintenance préventive"]
    UC24["LIT-24 · Exporter l'inventaire et les historiques"]
  end

  subgraph Lead["Cas du responsable d'équipe"]
    direction TB
    UC11["LIT-11 · Valider ou refuser un emprunt"]
    UC19["LIT-19 · Suivre les demandes internes"]
  end

  subgraph Member["Cas du membre"]
    direction TB
    UC10["LIT-10 · Demander un emprunt"]
    UC13["LIT-13 · Consulter l'historique d'un matériel"]
    UC16["LIT-16 · Signaler une panne"]
    UC18["LIT-18 · Déclarer un besoin"]
    UC25["LIT-25 · Recevoir les notifications"]
  end

  ADMIN --> UC01 & UC02 & UC03 & UC04 & UC05 & UC06 & UC07 & UC08 & UC09 & UC10 & UC11 & UC12 & UC13 & UC14 & UC15 & UC16 & UC17 & UC18 & UC19 & UC20 & UC21 & UC22 & UC23 & UC24 & UC25 & UC26
  LEAD --> UC01 & UC03 & UC07 & UC08 & UC09 & UC10 & UC11 & UC12 & UC13 & UC15 & UC16 & UC18 & UC19 & UC20 & UC25 & UC26
  MEMBER --> UC01 & UC03 & UC07 & UC08 & UC09 & UC10 & UC13 & UC15 & UC16 & UC18 & UC20 & UC25 & UC26
  ASSOC -.->|mêmes droits que MEMBER| MEMBER
  GUEST --> UC01 & UC03 & UC07 & UC20 & UC26
```

## Couverture des user stories

| Story | Cas d'utilisation | Acteur(s) | Permission (DOC-02) |
|-------|-------------------|-----------|---------------------|
| LIT-01 | Se connecter | Tous | Auth.js |
| LIT-02 | Gérer les comptes et rôles | Administrateur | `user:manage` |
| LIT-03 | Accéder selon son rôle | Tous | Contrôle serveur |
| LIT-04 | Enregistrer un matériel | Administrateur | `equipment:write` |
| LIT-05 | Modifier ou archiver un matériel | Administrateur | `equipment:write` |
| LIT-06 | Gérer les référentiels | Administrateur | `equipment:write` |
| LIT-07 | Rechercher et filtrer | Tous | `equipment:read` |
| LIT-08 | Tenir l'inventaire des composants | Administrateur (gestion) ; Admin, Lead, Member, Associé (consultation) | `stock:read` / `stock:write` |
| LIT-09 | Mettre à jour le stock | Système (emprunt : Admin, Lead, Member, Associé ; retour : Admin, Lead) | `loan:request` / `loan:return` (service) |
| LIT-10 | Demander un emprunt | Admin, Lead, Member, Associé | `loan:request` |
| LIT-11 | Valider ou refuser un emprunt | Admin, Lead (son équipe) | `loan:validate` |
| LIT-12 | Enregistrer un retour | Admin, Lead | `loan:return` |
| LIT-13 | Consulter l'historique | Admin, Lead, Member, Associé | `equipment:read` (GUEST exclu) |
| LIT-14 | Affecter durablement | Administrateur | `equipment:write` |
| LIT-15 | Alerter sur le stock faible | Admin, Lead, Member, Associé | `stock:read` |
| LIT-16 | Signaler une panne | Admin, Lead, Member, Associé | `maintenance:report` |
| LIT-17 | Enregistrer les interventions | Administrateur | `intervention:manage` |
| LIT-18 | Déclarer un besoin | Admin, Lead, Member, Associé | `request:create` |
| LIT-19 | Suivre les demandes | Admin (validation) ; Admin, Lead (avancement) | `request:validate` / `request:transition` — écart : LIT-19 confie la validation au responsable d'équipe (DOC-02, décision 6) |
| LIT-20 | Étiquette QR | Administrateur (impression) ; tous (scan) | `equipment:write` / `equipment:read` |
| LIT-21 | Consulter le journal | Administrateur | `audit:read` |
| LIT-22 | Tableau de bord | Administrateur | Écart (`dashboard:read`) |
| LIT-23 | Maintenance préventive | Administrateur | `intervention:manage` |
| LIT-24 | Exports Excel/PDF | Administrateur | Écart (`export:read`) |
| LIT-25 | Notifications | Admin, Lead, Member, Associé | Système |
| LIT-26 | Choisir la langue | Tous | Préférence utilisateur |

## Notes

- **Cas déclenchés par le système** : LIT-09 (mise à jour du stock) et LIT-25 (notifications) sont provoqués par un événement métier, pas par une action directe de l'acteur. Ils figurent tout de même dans le diagramme car leur résultat est visible par les rôles concernés.
- **Scan QR** : le scan d'une étiquette (LIT-20) ouvre la fiche du matériel après authentification. L'invité accède à la fiche en lecture seule.
- **Invité en lecture seule** : `GUEST` ne voit que le catalogue, la recherche et la fiche QR. Il n'a **pas** accès à l'historique (LIT-13), réservé aux rôles authentifiés.
- **Cas transverses** : les cas partagés par tous les acteurs sont regroupés une seule fois (groupe « Transverse ») pour éviter de dupliquer les mêmes nœuds sous chaque acteur.
- **Généralisation d'acteurs** : ASSOCIATE hérite des droits de MEMBER dans la matrice actuelle ; la flèche en pointillés évite de dupliquer les mêmes liens et allège le diagramme. La table de couverture reste la référence détaillée.
