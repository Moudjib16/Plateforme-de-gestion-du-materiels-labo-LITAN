import {
  PrismaClient,
  Role,
  EquipmentStatus,
  MovementType,
  LoanStatus,
  RequestStatus,
  RequestType,
  InterventionType,
  InterventionStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";

async function ensureUser(username: string, fullName: string, email: string, role: Role) {
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) return existing;
  return prisma.user.create({
    data: { username, fullName, email, role, passwordHash: await bcrypt.hash(PASSWORD, 12) },
  });
}

const CATEGORIES = {
  it: "Informatique (Lot 1)",
  iot: "Électronique & IoT (Lot 2)",
  lab: "Scientifique & test (Lot 3)",
  av: "Audiovisuel (Lot 4)",
  furn: "Mobilier (Lot 5)",
} as const;

const SUPPLIERS = {
  imported: "Fournisseur local (import)",
  local: "Fabrication locale",
  mix: "Mixte local / import",
} as const;

type Image = "it" | "iot" | "lab" | "av" | "furniture";
type Origin = keyof typeof SUPPLIERS;
type Item = [ref: string, name: string, cat: keyof typeof CATEGORIES, specs: string, qty: number, origin: Origin, image: Image];

const ITEMS: Item[] = [
  ["IT-001", "Station IA haute performance", "it", "Xeon/Threadripper 24 cœurs · 128 Go DDR5 ECC · 2× RTX 4090 24 Go · 4 To NVMe", 4, "imported", "it"],
  ["IT-002", "Portable station de recherche", "it", "Core i9 · 64 Go · RTX 4070/4080 12 Go · 2 To NVMe · 16\" QHD", 12, "imported", "it"],
  ["IT-003", "PC de bureau chercheur", "it", "Core i7-14700 · 32 Go DDR5 · 1 To NVMe · 2 écrans 27\"", 20, "imported", "it"],
  ["IT-004", "Serveur de calcul et stockage", "it", "Bi-Xeon Silver · 256 Go · 48 To RAID HDD + 4 To NVMe", 2, "imported", "it"],
  ["IT-005", "NAS 8 baies", "it", "64 To brut · RAID 6 · 10GbE SFP+", 2, "imported", "it"],
  ["IT-006", "Switch L3 managé 10G", "it", "24 ports PoE+ · 4× SFP+ 10G · VLAN/QoS", 3, "imported", "it"],
  ["IT-007", "Borne Wi-Fi 6E entreprise", "it", "Tri-bande · WPA3-Enterprise · PoE", 6, "imported", "it"],
  ["IT-008", "Onduleur double conversion 3 kVA", "it", "3000 VA / 2700 W · sinus pur · AVR", 6, "imported", "it"],
  ["IOT-001", "Kit Jetson Orin Nano/AGX", "iot", "8/32 Go unifiée · 40-275 TOPS · caméra + GPIO", 10, "imported", "iot"],
  ["IOT-002", "Kit Raspberry Pi 5 (8 Go)", "iot", "BCM2712 · 8 Go LPDDR4X · refroidisseur · microSD 128 Go", 25, "imported", "iot"],
  ["IOT-003", "Cartes ESP32-S3 / LoRa32", "iot", "Dual-core LX7 · Wi-Fi + BLE 5 · SX1262 868 MHz", 40, "imported", "iot"],
  ["IOT-004", "Cartes STM32 Nucleo/F4 Discovery", "iot", "Cortex-M4 · FPU · CAN · I/O industriel", 20, "imported", "iot"],
  ["IOT-005", "Arduino Uno R4 WiFi / Mega", "iot", "RA4M1 / ATmega2560 · shields et breadboards", 30, "imported", "iot"],
  ["IOT-006", "Kit DSRC / C-V2X OBU-RSU", "iot", "802.11p 5.9 GHz · GNSS haute précision", 8, "imported", "iot"],
  ["IOT-007", "Radio logicielle USRP / HackRF", "iot", "1 MHz-6 GHz · duplex · TCXO · antennes SMA", 4, "imported", "iot"],
  ["IOT-008", "Passerelle LoRaWAN industrielle", "iot", "8 canaux EU868 · Ethernet/4G · MQTT", 3, "imported", "iot"],
  ["IOT-009", "Pack capteurs environnement", "iot", "BME680 · PM2.5 · humidité sol · ultrasons", 30, "imported", "iot"],
  ["IOT-010", "Kit signaux biomédicaux ECG/EEG/EMG", "iot", "ECG 3 dérivations · MAX30102 · MPU6050", 15, "imported", "iot"],
  ["IOT-011", "Caméra de profondeur RealSense / OAK-D", "iot", "RGB-D + IMU · USB-C", 8, "imported", "iot"],
  ["IOT-012", "Châssis robot mobile autonome", "iot", "4WD · LiDAR 2D 360° · drivers · batterie", 4, "imported", "iot"],
  ["LAB-001", "Oscilloscope numérique 4 voies", "lab", "200 MHz · 2 GSa/s · écran 7\" · décodage série", 3, "imported", "lab"],
  ["LAB-002", "Analyseur logique USB 16 voies", "lab", "500 MHz · I2C/SPI/UART/CAN", 5, "imported", "lab"],
  ["LAB-003", "Alimentation de laboratoire programmable", "lab", "Triple sortie 0-30 V / 0-5 A · protection OCP", 4, "imported", "lab"],
  ["LAB-004", "Station de soudage et air chaud", "lab", "ESD · PID 100-480 °C · loupe et support", 4, "imported", "lab"],
  ["LAB-005", "Multimètre numérique True-RMS", "lab", "Auto-range · capacité/fréquence/température · CAT III 1000 V", 8, "imported", "lab"],
  ["LAB-006", "Clés de sécurité matérielles et lecteurs", "lab", "FIDO2/U2F USB-C · NFC/contact · TPM 2.0", 15, "imported", "lab"],
  ["AV-001", "Écran interactif 86\" 4K", "av", "Multi-touch · Android/OPS · partage sans fil", 2, "imported", "av"],
  ["AV-002", "Caméra PTZ 4K et speakerphone", "av", "Zoom 12× · cadrage auto · micro beamforming", 2, "imported", "av"],
  ["AV-003", "Projecteur laser et écran motorisé", "av", "5000 lumens · WUXGA · écran 300×200 cm", 1, "mix", "av"],
  ["FUR-001", "Établis modulaires et tapis ESD", "furn", "Structure acier · tapis antistatique · multiprises", 6, "mix", "furniture"],
  ["FUR-002", "Chaises ergonomiques et bureaux", "furn", "Support lombaire · bureaux mélaminé/métal · passe-câbles", 25, "local", "furniture"],
  ["FUR-003", "Armoires métalliques verrouillables", "furn", "Rack 19\" 42U + bacs ESD multi-tiroirs", 4, "mix", "furniture"],
];

const COMPONENTS = [
  ["Résistance 10 kΩ (lot 100)", "Résistance", 500, 100],
  ["Condensateur 100 nF (lot 100)", "Condensateur", 200, 50],
  ["Régulateur LM7805", "Régulateur", 150, 30],
  ["Microcontrôleur ATmega328P", "Microcontrôleur", 80, 20],
  ["Module Wi-Fi ESP8266", "Module RF", 60, 15],
  ["Capteur DHT22", "Capteur", 40, 10],
  ["Module relais 5 V", "Actionneur", 25, 8],
  ["Connecteur JST-XH 2 pins", "Connecteur", 300, 100],
  ["LED rouge 5 mm (lot 100)", "LED", 400, 100],
  ["Carte prototype PCB 5×7 cm", "PCB", 120, 30],
] as const;

async function main() {
  const team = await prisma.team.upsert({
    where: { name: "LITAN" },
    update: {},
    create: { name: "LITAN" },
  });

  // Comptes de démonstration retirés : on ne garde que les vrais comptes.
  const demo = await prisma.user.findMany({
    where: { username: { in: ["admin", "lead", "member", "associate", "guest"] } },
    select: { id: true },
  });
  const demoIds = demo.map((user) => user.id);
  if (demoIds.length > 0) {
    await prisma.auditLog.deleteMany({ where: { userId: { in: demoIds } } });
    await prisma.loan.deleteMany({ where: { requesterId: { in: demoIds } } });
    await prisma.request.deleteMany({ where: { requesterId: { in: demoIds } } });
    await prisma.intervention.updateMany({ where: { reportedById: { in: demoIds } }, data: { reportedById: null } });
    await prisma.stockMovement.deleteMany({ where: { userId: { in: demoIds } } });
    await prisma.user.deleteMany({ where: { id: { in: demoIds } } });
  }

  const kadache = await ensureUser("kadache", "Kadache Ahmed Rami", "a_kadache@estin.dz", Role.ADMIN);
  const chekoun = await ensureUser("chekoun", "Chekoun", "chekoun@estin.dz", Role.ADMIN);
  const djenadi = await ensureUser("djenadi", "Djenadi", "djenadi@estin.dz", Role.ADMIN);

  const categories: Record<string, string> = {};
  for (const name of Object.values(CATEGORIES)) {
    categories[name] = (await prisma.category.upsert({ where: { name }, update: {}, create: { name } })).id;
  }
  const suppliers: Record<string, string> = {};
  for (const name of Object.values(SUPPLIERS)) {
    suppliers[name] = (await prisma.supplier.upsert({ where: { name }, update: {}, create: { name } })).id;
  }
  const locationNames = ["Labo A", "Labo B", "Salle serveurs", "Réserve", "Salle de réunion", "Bureau doctorants"];
  const locations: Record<string, string> = {};
  for (const name of locationNames) {
    locations[name] = (await prisma.location.upsert({ where: { name }, update: {}, create: { name } })).id;
  }

  const locationFor = (cat: keyof typeof CATEGORIES, index: number) => {
    if (cat === "it") return index >= 3 ? "Salle serveurs" : index === 1 ? "Bureau doctorants" : "Labo A";
    if (cat === "av") return "Salle de réunion";
    if (cat === "furn") return "Bureau doctorants";
    return index % 2 === 0 ? "Labo A" : "Labo B";
  };

  const equipmentByRef: Record<string, { id: string }> = {};
  for (const [ref, name, cat, specs, qty, origin, image] of ITEMS) {
    const status = ref === "IT-001" || ref === "IT-004" ? EquipmentStatus.ASSIGNED : EquipmentStatus.AVAILABLE;
    const row = await prisma.equipment.upsert({
      where: { reference: ref },
      update: {
        designation: name,
        notes: `${specs}\nQuantité prévue : ${qty} · Origine : ${SUPPLIERS[origin]}`,
        imageUrl: `/materiel/${image}.svg`,
        categoryId: categories[CATEGORIES[cat]],
        supplierId: suppliers[SUPPLIERS[origin]],
        locationId: locations[locationFor(cat, ITEMS.findIndex((item) => item[0] === ref))],
      },
      create: {
        reference: ref,
        designation: name,
        notes: `${specs}\nQuantité prévue : ${qty} · Origine : ${SUPPLIERS[origin]}`,
        imageUrl: `/materiel/${image}.svg`,
        categoryId: categories[CATEGORIES[cat]],
        supplierId: suppliers[SUPPLIERS[origin]],
        locationId: locations[locationFor(cat, ITEMS.findIndex((item) => item[0] === ref))],
        acquisitionDate: new Date("2026-11-15"),
        status,
        assignedTeamId: status === EquipmentStatus.ASSIGNED ? team.id : null,
      },
    });
    equipmentByRef[ref] = { id: row.id };
  }

  // Quelques états variés pour que l'UI montre autre chose que du vert.
  await prisma.equipment.updateMany({
    where: { reference: { in: ["LAB-001", "IOT-011"] } },
    data: { status: EquipmentStatus.BROKEN },
  });
  await prisma.equipment.updateMany({
    where: { reference: "LAB-004" },
    data: { status: EquipmentStatus.MAINTENANCE },
  });

  const legacy = await prisma.component.findMany({
    where: { name: { in: ["Résistance 10kΩ", "Condensateur 100nF"] } },
    select: { id: true },
  });
  const legacyIds = legacy.map((component) => component.id);
  if (legacyIds.length > 0) {
    await prisma.stockMovement.deleteMany({ where: { componentId: { in: legacyIds } } });
    await prisma.component.deleteMany({ where: { id: { in: legacyIds } } });
  }

  for (const [name, type, quantity, minThreshold] of COMPONENTS) {
    const existing = await prisma.component.findFirst({ where: { name } });
    if (existing) continue;
    const component = await prisma.component.create({
      data: { name, type, quantity, minThreshold, locationId: locations["Réserve"] },
    });
    await prisma.stockMovement.create({
      data: {
        componentId: component.id,
        type: MovementType.IN,
        quantity,
        userId: kadache.id,
        note: "Stock initial",
      },
    });
  }

  if ((await prisma.loan.count()) === 0) {
    await prisma.loan.create({
      data: {
        equipmentId: equipmentByRef["IT-002"].id,
        requesterId: djenadi.id,
        startDate: new Date("2026-12-02"),
        endDate: new Date("2026-12-20"),
        status: LoanStatus.APPROVED,
        validatedById: kadache.id,
        validatedAt: new Date("2026-12-01"),
      },
    });
    await prisma.equipment.update({
      where: { id: equipmentByRef["IT-002"].id },
      data: { status: EquipmentStatus.LOANED, currentUserId: djenadi.id },
    });
    await prisma.loan.create({
      data: {
        equipmentId: equipmentByRef["IOT-002"].id,
        requesterId: chekoun.id,
        startDate: new Date("2026-12-08"),
        endDate: new Date("2026-12-15"),
        status: LoanStatus.PENDING,
      },
    });
    await prisma.loan.create({
      data: {
        equipmentId: equipmentByRef["LAB-005"].id,
        requesterId: kadache.id,
        startDate: new Date("2026-11-20"),
        endDate: new Date("2026-11-22"),
        status: LoanStatus.RETURNED,
        validatedById: kadache.id,
        validatedAt: new Date("2026-11-19"),
        returnedAt: new Date("2026-11-22"),
        returnCondition: "GOOD",
      },
    });
  }

  if ((await prisma.request.count()) === 0) {
    await prisma.request.createMany({
      data: [
        {
          requesterId: chekoun.id,
          type: RequestType.REPLENISHMENT,
          itemLabel: "Résistances 10 kΩ",
          justification: "Consommées par les TP de deuxième année.",
          quantity: 500,
          status: RequestStatus.APPROVED,
        },
        {
          requesterId: djenadi.id,
          type: RequestType.NEW_EQUIPMENT,
          itemLabel: "Station de soudage supplémentaire",
          justification: "Deux binômes attendent leur tour en TP.",
          quantity: 2,
          status: RequestStatus.PENDING,
        },
        {
          requesterId: kadache.id,
          type: RequestType.NEW_EQUIPMENT,
          itemLabel: "Caméra thermique FLIR",
          justification: "Maintenance préventive des cartes électroniques.",
          quantity: 1,
          status: RequestStatus.IN_PROGRESS,
        },
      ],
    });
  }

  if ((await prisma.intervention.count()) === 0) {
    await prisma.intervention.create({
      data: {
        equipmentId: equipmentByRef["LAB-001"].id,
        type: InterventionType.CORRECTIVE,
        status: InterventionStatus.OPEN,
        description: "Écran qui clignote et voie 2 qui dérive.",
        reportedById: chekoun.id,
      },
    });
    await prisma.intervention.create({
      data: {
        equipmentId: equipmentByRef["LAB-004"].id,
        type: InterventionType.PREVENTIVE,
        status: InterventionStatus.OPEN,
        description: "Entretien annuel de la station de soudage.",
        reportedById: kadache.id,
      },
    });
    await prisma.intervention.create({
      data: {
        equipmentId: equipmentByRef["IOT-011"].id,
        type: InterventionType.CORRECTIVE,
        status: InterventionStatus.CLOSED,
        description: "Caméra de profondeur non détectée.",
        result: "Câble USB remplacé, fonctionne.",
        reportedById: djenadi.id,
        closedAt: new Date("2026-11-28"),
      },
    });
    await prisma.maintenancePlan.createMany({
      data: [
        {
          equipmentId: equipmentByRef["IT-004"].id,
          intervalMonths: 6,
          lastDoneAt: new Date("2026-07-01"),
          nextDueAt: new Date("2027-01-01"),
        },
        {
          equipmentId: equipmentByRef["AV-003"].id,
          intervalMonths: 12,
          lastDoneAt: new Date("2026-03-15"),
          nextDueAt: new Date("2027-03-15"),
        },
      ],
    });
  }

  const counts = {
    users: await prisma.user.count(),
    equipment: await prisma.equipment.count(),
    components: await prisma.component.count(),
    loans: await prisma.loan.count(),
    requests: await prisma.request.count(),
    interventions: await prisma.intervention.count(),
    categories: await prisma.category.count(),
  };
  console.log("Seed OK", JSON.stringify(counts));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
