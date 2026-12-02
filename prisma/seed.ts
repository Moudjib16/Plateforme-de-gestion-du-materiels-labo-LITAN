import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password && process.env.NODE_ENV === "production") {
    throw new Error("SEED_ADMIN_PASSWORD est obligatoire en production.");
  }
  const adminPassword = password ?? "ChangeMe123!";
  const passwordHash = await bcrypt.hash(adminPassword, 12);

  await prisma.user.upsert({
    where: { username: "admin" },
    update: { passwordHash },
    create: {
      username: "admin",
      email: process.env.SEED_ADMIN_EMAIL ?? "admin@litan.local",
      fullName: "Administrateur LITAN",
      passwordHash,
      role: Role.ADMIN,
    },
  });
  console.log("Seed OK — compte admin disponible (mot de passe non affiché).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
