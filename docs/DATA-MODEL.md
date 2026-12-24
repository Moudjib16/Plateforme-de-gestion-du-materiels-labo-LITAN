# Modèle de données — LITAN

Référence du `prisma/schema.prisma` (TECH-02). Toute modification du schéma met ce document à jour dans la même PR.

Conventions : clés `id` en `cuid()`, horodatages `createdAt` / `updatedAt` sur chaque table, suppression logique par `isArchived` là où l'historique l'exige, montants en `Decimal`, jamais de `float` pour l'argent.

Ce document est le modèle physique de référence ; il remplace l'ébauche conceptuelle `docs/conception/modele-donnees.md` (PR #42), conservée pour les diagrammes. Écart assumé : ici l'archivage est un état (`ARCHIVED`) en plus de `isArchived`.

## Utilisateurs

```prisma
enum Role { ADMIN TEAM_LEAD MEMBER ASSOCIATE GUEST }

model User {
  id             String    @id @default(cuid())
  username       String    @unique
  email          String    @unique
  passwordHash   String
  fullName       String
  role           Role      @default(MEMBER)
  isActive       Boolean   @default(true)
  failedAttempts Int       @default(0)
  lockedUntil    DateTime?
  teamId         String?
  team           Team?     @relation(fields: [teamId], references: [id])
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
}
```

`Team` : `id`, `name` (unique), `isArchived`. Une équipe regroupe des `MEMBER` ; `TEAM_LEAD` valide les emprunts de son équipe.

## Inventaire

```prisma
enum EquipmentStatus { AVAILABLE LOANED ASSIGNED MAINTENANCE BROKEN ARCHIVED }

model Equipment {
  id             String          @id @default(cuid())
  reference      String          @unique
  designation    String
  categoryId     String
  supplierId     String?
  locationId     String?
  acquisitionDate DateTime?
  status         EquipmentStatus @default(AVAILABLE)
  currentUserId  String?
  assignedTeamId String?
  isArchived     Boolean         @default(false)
  notes          String?
}

model Category { id String @id @default(cuid()) name String @unique isArchived Boolean @default(false) }
model Location { id String @id @default(cuid()) name String @unique isArchived Boolean @default(false) }
model Supplier { id String @id @default(cuid()) name String @unique contact String? isArchived Boolean @default(false) }
```

**Contraintes**
- `reference` unique (index `Equipment_reference_key`). Insensible à la casse parce que la validation (`src/lib/validation/equipment.ts`) la met en majuscules avant toute écriture ; il n'y a pas d'index `lower(reference)` en base. Doublon → 409.
- Une catégorie / localisation / fournisseur référencé par un matériel ne peut pas être supprimé : `onDelete: Restrict` + contrôle applicatif renvoyant 409.
- Archivage : `isArchived = true` + `status = ARCHIVED` ; le matériel disparaît du catalogue mais reste dans l'historique.
- `status` et `currentUserId` dérivent des emprunts/affectations : un seul point d'écriture (`LoanService`, `EquipmentService`), jamais saisis librement.
- Exception, l'enregistrement (LIT-04) : il fixe l'état de départ d'un matériel déjà présent au labo. États permis : `AVAILABLE`, `ASSIGNED`, `MAINTENANCE`, `BROKEN` (`LOANED` naît d'un emprunt, `ARCHIVED` de LIT-05). `currentUserId` est renseigné si et seulement si l'état est `ASSIGNED`.

## Stock des composants

```prisma
model Component {
  id           String   @id @default(cuid())
  name         String
  type         String
  quantity     Int      @default(0)
  minThreshold Int      @default(0)
  locationId   String?
  entryDate    DateTime @default(now())
  exitDate     DateTime?
}

enum MovementType { IN OUT }

model StockMovement {
  id          String       @id @default(cuid())
  componentId String
  type        MovementType
  quantity    Int          // > 0, le signe est porté par `type`
  date        DateTime     @default(now())
  userId      String
  note        String?
}
```

**Contraintes**
- `quantity >= 0` : vérifié dans la transaction ; le `CHECK` en base sera ajouté par migration (pas encore écrit).
- Une sortie supérieure au stock est refusée (409), jamais de stock négatif.
- Chaque entrée/sortie crée un `StockMovement` daté, dans la même transaction que la mise à jour de `Component.quantity`.
- Seuil : `quantity <= minThreshold` déclenche l'alerte (LIT-15) — calcul à la lecture, pas de champ dénormalisé.

## Emprunts

```prisma
enum LoanStatus { PENDING APPROVED REJECTED RETURNED CANCELLED }

model Loan {
  id              String     @id @default(cuid())
  equipmentId     String
  requesterId     String
  startDate       DateTime
  endDate         DateTime
  status          LoanStatus @default(PENDING)
  rejectReason    String?
  validatedById   String?
  validatedAt     DateTime?
  returnedAt      DateTime?
  returnCondition ReturnCondition? // état saisi au retour
  overdueReminderSentAt DateTime? // LIT-25 : rappel de retard envoyé une seule fois
  createdAt       DateTime   @default(now())
}
```

**Contraintes**
- Chevauchement interdit : aucune période `[startDate, endDate]` ne chevauche un emprunt `APPROVED` du même matériel. Vérifié dans la transaction (verrou `SELECT ... FOR UPDATE` sur le matériel) ; la contrainte d'exclusion `btree_gist` serait la ceinture en plus, hors périmètre pour l'instant.
- Un invité (`GUEST`) ne peut pas créer d'emprunt.
- Une demande ne peut pas porter sur un matériel `ASSIGNED`, `ARCHIVED` ou `BROKEN`.
- Transitions :

```
PENDING ──approve──▶ APPROVED ──return──▶ RETURNED
   │                     │
   ├──reject──▶ REJECTED └──cancel──▶ CANCELLED
   └──cancel──▶ CANCELLED
```

Approbation : `Equipment.status = LOANED`, `currentUserId = requesterId`. Retour : `status = RETURNED` ; si `returnCondition = BROKEN` alors `Equipment.status = BROKEN` (pas de remise à disposition), sinon `AVAILABLE` et `currentUserId = null`.

Notifications (LIT-25) : `overdueReminderSentAt` est renseigné dans la même transaction que l'audit `LOAN_OVERDUE_REMINDER` après l'envoi du rappel. Un emprunt est en retard quand `status = APPROVED` et `endDate < jour UTC courant` ; le rappel part donc le lendemain de l'échéance, une seule fois. L'email de décision (validation ou refus) est envoyé au demandeur après la transaction ; un échec SMTP n'annule pas la décision.

## Maintenance

```prisma
enum InterventionType { CORRECTIVE PREVENTIVE }
enum InterventionStatus { OPEN CLOSED }

model Intervention {
  id           String            @id @default(cuid())
  equipmentId  String
  type         InterventionType
  status       InterventionStatus @default(OPEN)
  date         DateTime          @default(now())
  technician   String?
  cost         Decimal?          @db.Decimal(10, 2)
  result       String?
  description  String?           // obligatoire pour un signalement de panne
  photoUrl     String?
  reportedById String?
  closedAt     DateTime?
}

model MaintenancePlan {
  id             String   @id @default(cuid())
  equipmentId    String
  intervalMonths Int
  lastDoneAt     DateTime?
  nextDueAt      DateTime
  isActive       Boolean  @default(true)
}
```

**Contraintes**
- Signalement (LIT-16) : `description` obligatoire, `type = CORRECTIVE`, `status = OPEN`, `Equipment.status = BROKEN`.
- Clôture (LIT-17) : `status = CLOSED`, `closedAt` renseigné ; si le résultat est concluant → `Equipment.status = AVAILABLE`.
- Plan préventif (LIT-23) : un seul plan actif par matériel ; `nextDueAt = lastDoneAt + intervalMonths` (ou `aujourd'hui + intervalMonths` sans historique). À échéance, une intervention `PREVENTIVE OPEN` datée de `nextDueAt` est créée une seule fois (contrôle au chargement du tableau de bord et de `/maintenance`, pas de cron en S4). La clôture d'une intervention préventive, ou son enregistrement, avance le plan actif : `lastDoneAt` puis `nextDueAt = lastDoneAt + intervalMonths` (audité dans la même transaction).

## Demandes internes

```prisma
enum RequestType { NEW_EQUIPMENT REPLENISHMENT }
enum RequestStatus { PENDING APPROVED IN_PROGRESS DELIVERED REJECTED }

model Request {
  id           String        @id @default(cuid())
  requesterId  String
  type         RequestType
  itemLabel     String            // ce qui est demandé (libre)
  componentId   String?           // renseigné pour un réapprovisionnement
  justification String
  quantity     Int
  status       RequestStatus @default(PENDING)
  statusHistory Json         @default("[]") // [{ status, at, byId }]
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt
}
```

**Contraintes**
- Aucun saut d'étape : `PENDING → APPROVED → IN_PROGRESS → DELIVERED`, ou `PENDING → REJECTED`. Toute autre transition renvoie 409.
- Chaque transition ajoute une entrée datée dans `statusHistory` — visible par le demandeur.

## Journal

```prisma
model AuditLog {
  id         String   @id @default(cuid())
  userId     String?
  action     String   // LOGIN, EQUIPMENT_CREATE, LOAN_APPROVE, USER_DISABLE…
  entityType String
  entityId   String?
  payload    Json?
  ip         String?
  createdAt  DateTime @default(now())
}
```

Append-only : aucune route de mise à jour/suppression. Filtres (LIT-21) sur `userId`, `action`, `createdAt`.

## Récapitulatif des contraintes critiques

| Règle | Où | Erreur |
| --- | --- | --- |
| Référence matériel unique | DB index unique | 409 |
| Stock jamais négatif | transaction (CHECK à venir) | 409 |
| Pas d'emprunts qui se chevauchent | transaction (puis exclusion) | 409 |
| Un compte désactivé ne se connecte pas | `authorize()` | 401 |
| 5 échecs → blocage 15 min | `authorize()` | 423 |
| URL interdite par rôle | `rbac.can()` | 403 |
| Pas de saut d'état (demandes) | service | 409 |
| Entité utilisée non supprimable | FK `Restrict` | 409 |
