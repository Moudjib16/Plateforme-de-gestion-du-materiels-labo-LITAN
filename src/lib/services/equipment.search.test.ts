import type { EquipmentStatus } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { equipmentFiltersSchema } from "@/lib/validation/equipment";
import { listCatalogue } from "./equipment";

/**
 * LIT-07 — recherche et filtres du catalogue. Test d'intégration : PostgreSQL réel,
 * 200 matériels propres à l'exécution, supprimés à la fin.
 */
const RUN = `s${Date.now().toString(36)}`;
const ALL = { page: 1, pageSize: 100, skip: 0, take: 100 };
const STATUSES: EquipmentStatus[] = ["AVAILABLE", "LOANED", "MAINTENANCE", "BROKEN"];

let scopes: string[];
let rooms: string[];

function list(query: Record<string, string>) {
  return listCatalogue(ALL, equipmentFiltersSchema.parse(query));
}

beforeAll(async () => {
  scopes = await Promise.all(
    ["Oscilloscopes", "Multimètres"].map(
      async (name) => (await prisma.category.create({ data: { name: `${RUN} ${name}` } })).id,
    ),
  );
  rooms = await Promise.all(
    ["Salle A", "Salle B"].map(
      async (name) => (await prisma.location.create({ data: { name: `${RUN} ${name}` } })).id,
    ),
  );
  // i = 0..199 : catégorie i % 2, salle (i >> 1) % 2, état i % 4 — chaque combinaison est connue.
  await prisma.equipment.createMany({
    data: Array.from({ length: 200 }, (_, i) => ({
      reference: `${RUN}-${String(i).padStart(3, "0")}`.toUpperCase(),
      designation: i % 2 === 0 ? `Oscilloscope ${RUN} n°${i}` : `Multimètre ${RUN} n°${i}`,
      categoryId: scopes[i % 2],
      locationId: rooms[(i >> 1) % 2],
      status: STATUSES[i % 4],
    })),
  });
  await prisma.equipment.create({
    data: {
      reference: `${RUN}-ARCH`.toUpperCase(),
      designation: `Oscilloscope ${RUN} archivé`,
      categoryId: scopes[0],
      status: "ARCHIVED",
      isArchived: true,
    },
  });
});

afterAll(async () => {
  await prisma.equipment.deleteMany({ where: { reference: { startsWith: RUN.toUpperCase() } } });
  await prisma.category.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.location.deleteMany({ where: { name: { startsWith: RUN } } });
  await prisma.$disconnect();
});

describe("listCatalogue — LIT-07", () => {
  it("la recherche porte sur la désignation, sans tenir compte de la casse", async () => {
    const { total, items } = await list({ search: `OSCILLOSCOPE ${RUN}` });
    expect(total).toBe(100);
    expect(items.every((item) => item.designation.startsWith("Oscilloscope"))).toBe(true);
  });

  it("la recherche porte sur la référence", async () => {
    const { total, items } = await list({ search: `${RUN}-042`.toLowerCase() });
    expect(total).toBe(1);
    expect(items[0].reference).toBe(`${RUN}-042`.toUpperCase());
  });

  it("un matériel archivé reste hors du catalogue, même recherché", async () => {
    const { items } = await list({ search: `${RUN}-ARCH` });
    expect(items).toEqual([]);
  });

  it("catégorie + localisation + état se cumulent", async () => {
    // catégorie 0 → i pair ; salle 1 → (i >> 1) impair ; LOANED → i % 4 === 1 : jamais pair.
    expect((await list({ categoryId: scopes[0], locationId: rooms[1], status: "LOANED" })).total).toBe(0);
    // catégorie 0, salle 1, MAINTENANCE → i % 4 === 2 : i = 2, 6, 10… → 50.
    const { total, items } = await list({
      categoryId: scopes[0],
      locationId: rooms[1],
      status: "MAINTENANCE",
    });
    expect(total).toBe(50);
    expect(items.every((item) => item.status === "MAINTENANCE")).toBe(true);
  });

  it("« Disponibles uniquement » ne garde que l'état Disponible", async () => {
    const { total, items } = await list({ categoryId: scopes[0], available: "true" });
    expect(total).toBe(50);
    expect(items.every((item) => item.status === "AVAILABLE")).toBe(true);
    // Combinée à un autre état, la case ne renvoie rien.
    expect((await list({ categoryId: scopes[0], available: "true", status: "BROKEN" })).total).toBe(0);
  });

  it("critère d'acceptation : deux filtres combinés sur 200 matériels en moins de 2 s", async () => {
    const started = performance.now();
    const { total } = await list({ search: RUN, status: "BROKEN" });
    const elapsed = performance.now() - started;
    expect(total).toBe(50);
    expect(elapsed).toBeLessThan(2000);
  });
});
