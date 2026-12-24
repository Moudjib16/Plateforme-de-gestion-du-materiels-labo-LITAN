import {
  EquipmentStatus,
  InterventionStatus,
  InterventionType,
  LoanStatus,
  MovementReason,
  MovementType,
  PrismaClient,
  RequestStatus,
  RequestType,
  ReturnCondition,
  Role,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function upsertUser(username: string, fullName: string, role: Role, teamId?: string) {
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password && process.env.NODE_ENV === "production") {
    throw new Error("SEED_ADMIN_PASSWORD est obligatoire en production.");
  }
  const passwordHash = await bcrypt.hash(password ?? "ChangeMe123!", 12);
  return prisma.user.upsert({
    where: { username },
    update: {},
    create: {
      username,
      fullName,
      email: `${username}@litan.local`,
      passwordHash,
      role,
      teamId,
    },
  });
}

async function main() {
  const team = await prisma.team.upsert({
    where: { name: "LITAN" },
    update: {},
    create: { name: "LITAN" },
  });
  await prisma.team.upsert({
    where: { name: "Systèmes Embarqués" },
    update: {},
    create: { name: "Systèmes Embarqués" },
  });

  const admin = await upsertUser("admin", "Administrateur LITAN", Role.ADMIN);
  const lead = await upsertUser("lead", "Responsable d'équipe", Role.TEAM_LEAD, team.id);
  const member = await upsertUser("member", "Membre permanent", Role.MEMBER, team.id);
  const associate = await upsertUser("associate", "Membre associé", Role.ASSOCIATE, team.id);
  await upsertUser("guest", "Invité", Role.GUEST);

  const [catOsc, catMul, catGen, catTool, catAli, catAna] = await Promise.all(
    [
      "Oscilloscopes",
      "Multimètres",
      "Générateurs",
      "Outillage",
      "Alimentations",
      "Analyseurs & RF",
    ].map((name) => prisma.category.upsert({ where: { name }, update: {}, create: { name } })),
  );

  const [locA, locB, locRes, locMes] = await Promise.all(
    ["Labo A", "Labo B", "Réserve", "Salle Mesure"].map((name) =>
      prisma.location.upsert({ where: { name }, update: {}, create: { name } }),
    ),
  );

  const [supRS, supMouser, supFarnell] = await Promise.all(
    [
      { name: "RS Components", contact: "ventes@rs.example" },
      { name: "Mouser Electronics", contact: "orders@mouser.example" },
      { name: "Farnell", contact: "support@farnell.example" },
    ].map((s) =>
      prisma.supplier.upsert({
        where: { name: s.name },
        update: {},
        create: s,
      }),
    ),
  );

  // 12 équipements couvrant tous les états du catalogue
  const equipmentSpecs = [
    {
      reference: "OSC-001",
      designation: "Oscilloscope Rigol DS1054Z (50 MHz, 4 voies)",
      categoryId: catOsc.id,
      locationId: locA.id,
      supplierId: supRS.id,
      acquisitionDate: new Date("2026-01-15"),
      status: EquipmentStatus.AVAILABLE,
    },
    {
      reference: "MUL-001",
      designation: "Multimètre Fluke 87V",
      categoryId: catMul.id,
      locationId: locA.id,
      supplierId: supRS.id,
      acquisitionDate: new Date("2026-01-15"),
      status: EquipmentStatus.AVAILABLE,
    },
    {
      reference: "GEN-001",
      designation: "Générateur de fonctions Siglent SDG1032X",
      categoryId: catGen.id,
      locationId: locA.id,
      supplierId: supRS.id,
      acquisitionDate: new Date("2026-01-15"),
      status: EquipmentStatus.AVAILABLE,
    },
    {
      reference: "ANA-001",
      designation: "Analyseur logique Saleae Logic Pro 16",
      categoryId: catAna.id,
      locationId: locMes.id,
      supplierId: supMouser.id,
      acquisitionDate: new Date("2026-03-10"),
      status: EquipmentStatus.AVAILABLE,
    },
    {
      reference: "ALI-001",
      designation: "Alimentation de laboratoire Aim-TTi EX354RD",
      categoryId: catAli.id,
      locationId: locA.id,
      supplierId: supFarnell.id,
      acquisitionDate: new Date("2025-11-20"),
      status: EquipmentStatus.AVAILABLE,
    },
    {
      reference: "MUL-002",
      designation: "Multimètre Keysight U1242C",
      categoryId: catMul.id,
      locationId: locA.id,
      supplierId: supMouser.id,
      acquisitionDate: new Date("2025-11-01"),
      status: EquipmentStatus.LOANED,
      currentUserId: associate.id,
    },
    {
      reference: "OSC-003",
      designation: "Oscilloscope portable Fluke 123B",
      categoryId: catOsc.id,
      locationId: locB.id,
      supplierId: supRS.id,
      acquisitionDate: new Date("2025-10-05"),
      status: EquipmentStatus.LOANED,
      currentUserId: member.id,
    },
    {
      reference: "OUT-001",
      designation: "Station de soudage Hakko FX-888D",
      categoryId: catTool.id,
      locationId: locB.id,
      supplierId: supFarnell.id,
      acquisitionDate: new Date("2025-06-20"),
      status: EquipmentStatus.ASSIGNED,
      currentUserId: member.id,
    },
    {
      reference: "ANA-002",
      designation: "Analyseur de spectre Siglent SSA3021X",
      categoryId: catAna.id,
      locationId: locMes.id,
      supplierId: supMouser.id,
      acquisitionDate: new Date("2025-04-12"),
      status: EquipmentStatus.ASSIGNED,
      assignedTeamId: team.id,
    },
    {
      reference: "GEN-002",
      designation: "Alimentation programmable Rigol DP832",
      categoryId: catAli.id,
      locationId: locA.id,
      supplierId: supRS.id,
      acquisitionDate: new Date("2025-03-15"),
      status: EquipmentStatus.MAINTENANCE,
    },
    {
      reference: "OSC-002",
      designation: "Oscilloscope Tektronix TBS1052C",
      categoryId: catOsc.id,
      locationId: locB.id,
      supplierId: supRS.id,
      acquisitionDate: new Date("2025-09-10"),
      status: EquipmentStatus.BROKEN,
      notes: "Écran noir au démarrage.",
    },
    {
      reference: "OUT-002",
      designation: "Station air chaud Quick 861DW",
      categoryId: catTool.id,
      locationId: locB.id,
      supplierId: supFarnell.id,
      acquisitionDate: new Date("2025-05-08"),
      status: EquipmentStatus.BROKEN,
      notes: "Capteur de température hors service.",
    },
  ];

  const eqByRef = new Map<string, { id: string; reference: string }>();
  for (const spec of equipmentSpecs) {
    const row = await prisma.equipment.upsert({
      where: { reference: spec.reference },
      update: {},
      create: spec,
      select: { id: true, reference: true },
    });
    eqByRef.set(row.reference, row);
  }

  const eq = (ref: string) => eqByRef.get(ref)!;

  // 8 composants (dont 3 en alerte de stock faible)
  const componentSpecs = [
    { name: "Résistance 10kΩ", type: "Résistance", quantity: 500, minThreshold: 100, loc: locRes.id },
    { name: "Condensateur 100nF", type: "Condensateur", quantity: 200, minThreshold: 50, loc: locRes.id },
    { name: "Microcontrôleur STM32F407", type: "Circuit intégré", quantity: 18, minThreshold: 5, loc: locB.id },
    { name: "Module ESP32-WROOM-32", type: "Module RF", quantity: 24, minThreshold: 10, loc: locB.id },
    { name: "Capteur DHT22 température/humidité", type: "Capteur", quantity: 14, minThreshold: 5, loc: locA.id },
    { name: "Connecteur SMA femelle", type: "Connectique", quantity: 3, minThreshold: 10, loc: locRes.id },
    { name: "Fusible 5A rapide (5x20mm)", type: "Protection", quantity: 4, minThreshold: 15, loc: locRes.id },
    { name: "Sonde oscilloscope x10", type: "Accessoire", quantity: 2, minThreshold: 6, loc: locMes.id },
  ];

  for (const item of componentSpecs) {
    const existing = await prisma.component.findFirst({ where: { name: item.name } });
    if (existing) continue;
    const component = await prisma.component.create({
      data: {
        name: item.name,
        type: item.type,
        quantity: item.quantity,
        minThreshold: item.minThreshold,
        locationId: item.loc,
      },
    });
    await prisma.stockMovement.create({
      data: {
        componentId: component.id,
        type: MovementType.IN,
        reason: MovementReason.RECEIPT,
        quantity: item.quantity,
        userId: admin.id,
        note: "Stock initial",
      },
    });
  }

  // Emprunts : 2 en attente, 2 validés en cours, 1 retourné
  const loanSpecs = [
    {
      equipmentId: eq("MUL-001").id,
      requesterId: member.id,
      startDate: new Date("2026-12-26"),
      endDate: new Date("2026-12-30"),
      status: LoanStatus.PENDING,
    },
    {
      equipmentId: eq("ANA-001").id,
      requesterId: associate.id,
      startDate: new Date("2026-12-27"),
      endDate: new Date("2027-01-03"),
      status: LoanStatus.PENDING,
    },
    {
      equipmentId: eq("MUL-002").id,
      requesterId: associate.id,
      validatedById: lead.id,
      validatedAt: new Date("2026-12-20T10:00:00Z"),
      startDate: new Date("2026-12-20"),
      endDate: new Date("2026-12-28"),
      status: LoanStatus.APPROVED,
    },
    {
      equipmentId: eq("OSC-003").id,
      requesterId: member.id,
      validatedById: admin.id,
      validatedAt: new Date("2026-12-19T14:00:00Z"),
      startDate: new Date("2026-12-19"),
      endDate: new Date("2026-12-27"),
      status: LoanStatus.APPROVED,
    },
    {
      equipmentId: eq("GEN-001").id,
      requesterId: member.id,
      validatedById: lead.id,
      validatedAt: new Date("2026-12-05T09:00:00Z"),
      startDate: new Date("2026-12-06"),
      endDate: new Date("2026-12-10"),
      returnedAt: new Date("2026-12-10T16:30:00Z"),
      returnCondition: ReturnCondition.GOOD,
      status: LoanStatus.RETURNED,
    },
  ];

  for (const spec of loanSpecs) {
    const exists = await prisma.loan.findFirst({
      where: { equipmentId: spec.equipmentId, status: spec.status },
    });
    if (!exists) {
      await prisma.loan.create({ data: spec });
    }
  }

  // Interventions : 2 pannes ouvertes, 2 clôturées
  const interventionSpecs = [
    {
      equipmentId: eq("OSC-002").id,
      type: InterventionType.CORRECTIVE,
      status: InterventionStatus.OPEN,
      date: new Date("2026-12-22T09:00:00Z"),
      description: "L'écran reste noir malgré l'alimentation branchée.",
      reportedById: member.id,
    },
    {
      equipmentId: eq("OUT-002").id,
      type: InterventionType.CORRECTIVE,
      status: InterventionStatus.OPEN,
      date: new Date("2026-12-23T11:30:00Z"),
      description: "Affichage température bloqué à 0°C, buse ne chauffe plus.",
      reportedById: associate.id,
    },
    {
      equipmentId: eq("GEN-002").id,
      type: InterventionType.PREVENTIVE,
      status: InterventionStatus.CLOSED,
      date: new Date("2026-11-15T10:00:00Z"),
      closedAt: new Date("2026-11-16T15:00:00Z"),
      description: "Étalonnage annuel de la sortie 30V.",
      technician: "Service métrologie ESTIN",
      cost: 4500,
      result: "Étalonnage conforme, dérive < 0,1 %.",
      reportedById: admin.id,
    },
    {
      equipmentId: eq("OSC-001").id,
      type: InterventionType.CORRECTIVE,
      status: InterventionStatus.CLOSED,
      date: new Date("2026-10-08T08:30:00Z"),
      closedAt: new Date("2026-10-09T17:00:00Z"),
      description: "Connecteur BNC voie 2 desserré.",
      technician: "Atelier maintenance ESTIN",
      cost: 1800,
      result: "Connecteur remplacé et testé sur signal carré 1 kHz.",
      reportedById: lead.id,
    },
  ];

  for (const spec of interventionSpecs) {
    const exists = await prisma.intervention.findFirst({
      where: { equipmentId: spec.equipmentId, status: spec.status, type: spec.type },
    });
    if (!exists) {
      await prisma.intervention.create({ data: spec });
    }
  }

  // Plans de maintenance préventive (1 à échéance échue + 2 à venir)
  const planSpecs = [
    {
      equipmentId: eq("OSC-001").id,
      intervalMonths: 6,
      lastDoneAt: new Date("2026-06-20T00:00:00Z"),
      nextDueAt: new Date("2026-12-20T00:00:00Z"),
      isActive: true,
    },
    {
      equipmentId: eq("OUT-001").id,
      intervalMonths: 12,
      lastDoneAt: new Date("2026-06-01T00:00:00Z"),
      nextDueAt: new Date("2027-06-01T00:00:00Z"),
      isActive: true,
    },
    {
      equipmentId: eq("GEN-001").id,
      intervalMonths: 6,
      lastDoneAt: new Date("2026-09-15T00:00:00Z"),
      nextDueAt: new Date("2027-03-15T00:00:00Z"),
      isActive: true,
    },
  ];

  for (const spec of planSpecs) {
    const exists = await prisma.maintenancePlan.findFirst({
      where: { equipmentId: spec.equipmentId },
    });
    if (!exists) {
      await prisma.maintenancePlan.create({ data: spec });
    }
  }

  // Demandes internes (4 statuts représentés)
  const requestSpecs = [
    {
      requesterId: member.id,
      type: RequestType.REPLENISHMENT,
      itemLabel: "Sondes oscilloscope 100 MHz (lot de 4)",
      justification: "TP électronique analogique S2.",
      quantity: 4,
      status: RequestStatus.PENDING,
      statusHistory: [{ status: "PENDING", at: "2026-12-21T09:00:00.000Z", byId: member.id }],
    },
    {
      requesterId: associate.id,
      type: RequestType.NEW_EQUIPMENT,
      itemLabel: "Caméra thermique FLIR C5",
      justification: "Détection de points chauds sur cartes de puissance.",
      quantity: 1,
      status: RequestStatus.APPROVED,
      statusHistory: [
        { status: "PENDING", at: "2026-12-18T11:00:00.000Z", byId: associate.id },
        { status: "APPROVED", at: "2026-12-19T14:30:00.000Z", byId: admin.id },
      ],
    },
    {
      requesterId: member.id,
      type: RequestType.REPLENISHMENT,
      itemLabel: "Connecteurs SMA femelle (lot de 50)",
      justification: "Stock sous le seuil minimal.",
      quantity: 50,
      status: RequestStatus.IN_PROGRESS,
      statusHistory: [
        { status: "PENDING", at: "2026-12-15T08:00:00.000Z", byId: member.id },
        { status: "APPROVED", at: "2026-12-16T10:00:00.000Z", byId: admin.id },
        { status: "IN_PROGRESS", at: "2026-12-20T16:00:00.000Z", byId: lead.id },
      ],
    },
    {
      requesterId: lead.id,
      type: RequestType.REPLENISHMENT,
      itemLabel: "Bobines d'étain sans plomb 0,8 mm",
      justification: "Réapprovisionnement poste soudure Labo B.",
      quantity: 5,
      status: RequestStatus.DELIVERED,
      statusHistory: [
        { status: "PENDING", at: "2026-12-01T09:00:00.000Z", byId: lead.id },
        { status: "APPROVED", at: "2026-12-02T10:00:00.000Z", byId: admin.id },
        { status: "IN_PROGRESS", at: "2026-12-04T11:00:00.000Z", byId: admin.id },
        { status: "DELIVERED", at: "2026-12-09T15:00:00.000Z", byId: admin.id },
      ],
    },
  ];

  for (const spec of requestSpecs) {
    const exists = await prisma.request.findFirst({ where: { itemLabel: spec.itemLabel } });
    if (!exists) {
      await prisma.request.create({ data: spec });
    }
  }

  // Traces d'audit initiales pour /journal et historique matériel
  const existingLogs = await prisma.auditLog.count();
  if (existingLogs < 6) {
    await prisma.auditLog.createMany({
      data: [
        {
          userId: admin.id,
          action: "EQUIPMENT_CREATE",
          entityType: "Equipment",
          entityId: eq("OSC-001").id,
          payload: { reference: "OSC-001", status: "AVAILABLE" },
          ip: "127.0.0.1",
          createdAt: new Date("2026-12-15T09:00:00Z"),
        },
        {
          userId: admin.id,
          action: "EQUIPMENT_ASSIGN",
          entityType: "Equipment",
          entityId: eq("OUT-001").id,
          payload: { assignedUserId: member.id, assignedUserName: member.fullName },
          ip: "127.0.0.1",
          createdAt: new Date("2026-12-16T11:15:00Z"),
        },
        {
          userId: admin.id,
          action: "EQUIPMENT_ASSIGN",
          entityType: "Equipment",
          entityId: eq("ANA-002").id,
          payload: { assignedTeamId: team.id, assignedTeamName: team.name },
          ip: "127.0.0.1",
          createdAt: new Date("2026-12-17T14:20:00Z"),
        },
        {
          userId: lead.id,
          action: "LOAN_APPROVE",
          entityType: "Equipment",
          entityId: eq("MUL-002").id,
          payload: { startDate: "2026-12-20", endDate: "2026-12-28" },
          ip: "127.0.0.1",
          createdAt: new Date("2026-12-20T10:00:00Z"),
        },
        {
          userId: member.id,
          action: "INTERVENTION_REPORT",
          entityType: "Equipment",
          entityId: eq("OSC-002").id,
          payload: { reason: "Écran noir au démarrage" },
          ip: "127.0.0.1",
          createdAt: new Date("2026-12-22T09:00:00Z"),
        },
        {
          userId: associate.id,
          action: "INTERVENTION_REPORT",
          entityType: "Equipment",
          entityId: eq("OUT-002").id,
          payload: { reason: "Capteur de température hors service" },
          ip: "127.0.0.1",
          createdAt: new Date("2026-12-23T11:30:00Z"),
        },
        {
          userId: admin.id,
          action: "MAINTENANCE_PLAN_CREATE",
          entityType: "Equipment",
          entityId: eq("OSC-001").id,
          payload: { intervalMonths: 6, nextDueAt: "2026-12-20T00:00:00.000Z" },
          ip: "127.0.0.1",
          createdAt: new Date("2026-12-18T10:00:00Z"),
        },
      ],
    });
  }

  console.log(
    "Seed OK — 5 comptes, 12 matériels, 8 composants (3 faibles), 5 emprunts, 4 interventions, 3 plans préventifs, 4 demandes.",
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
