import { PrismaClient, Role, EquipmentStatus, MovementType, LoanStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function user(username: string, fullName: string, role: Role, teamId?: string) {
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

  const admin = await user("admin", "Administrateur LITAN", Role.ADMIN);
  await user("lead", "Responsable d'équipe", Role.TEAM_LEAD, team.id);
  const member = await user("member", "Membre permanent", Role.MEMBER, team.id);
  await user("associate", "Membre associé", Role.ASSOCIATE, team.id);
  await user("guest", "Invité", Role.GUEST);

  const categories = await Promise.all(
    ["Oscilloscopes", "Multimètres", "Générateurs", "Outillage"].map((name) =>
      prisma.category.upsert({ where: { name }, update: {}, create: { name } }),
    ),
  );
  const locations = await Promise.all(
    ["Labo A", "Labo B", "Réserve"].map((name) =>
      prisma.location.upsert({ where: { name }, update: {}, create: { name } }),
    ),
  );
  const supplier = await prisma.supplier.upsert({
    where: { name: "RS Components" },
    update: {},
    create: { name: "RS Components", contact: "ventes@rs.example" },
  });

  const equipmentData = [
    { reference: "OSC-001", designation: "Oscilloscope Rigol DS1054Z", category: 0 },
    { reference: "MUL-001", designation: "Multimètre Fluke 87V", category: 1 },
    { reference: "GEN-001", designation: "Générateur de fonctions Siglent SDG1032X", category: 2 },
  ];
  const equipment = [];
  for (const item of equipmentData) {
    equipment.push(
      await prisma.equipment.upsert({
        where: { reference: item.reference },
        update: {},
        create: {
          reference: item.reference,
          designation: item.designation,
          categoryId: categories[item.category].id,
          locationId: locations[0].id,
          supplierId: supplier.id,
          acquisitionDate: new Date("2026-01-15"),
          status: EquipmentStatus.AVAILABLE,
        },
      }),
    );
  }

  const stock = [
    { name: "Résistance 10kΩ", type: "Résistance", quantity: 500, minThreshold: 100 },
    { name: "Condensateur 100nF", type: "Condensateur", quantity: 200, minThreshold: 50 },
  ];
  for (const item of stock) {
    const existing = await prisma.component.findFirst({ where: { name: item.name } });
    if (existing) continue;
    const component = await prisma.component.create({
      data: { ...item, locationId: locations[2].id },
    });
    await prisma.stockMovement.create({
      data: {
        componentId: component.id,
        type: MovementType.IN,
        quantity: item.quantity,
        userId: admin.id,
        note: "Stock initial",
      },
    });
  }

  const hasLoan = await prisma.loan.findFirst({ where: { equipmentId: equipment[1].id } });
  if (!hasLoan) {
    await prisma.loan.create({
      data: {
        equipmentId: equipment[1].id,
        requesterId: member.id,
        startDate: new Date("2026-12-08"),
        endDate: new Date("2026-12-12"),
        status: LoanStatus.PENDING,
      },
    });
  }

  console.log("Seed OK — 5 comptes, 3 matériels, 2 composants, 1 emprunt en attente.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
