import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MailMessage, MailTransport } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { approveLoan, rejectLoan, requestLoan } from "./loans";
import { sendOverdueReminders } from "./notifications";

/**
 * LIT-25 — « Email envoyé à chaque validation ou refus, et le lendemain de la
 * date de retour dépassée ». Tests d'intégration sur PostgreSQL réel ; le
 * transport SMTP est remplacé par un enregistreur en mémoire.
 */
const RUN = `n${Date.now().toString(36)}`;

let requesterId: string;
let requesterEmail: string;
let adminId: string;
let categoryId: string;

const equipmentIds: string[] = [];
const loanIds: string[] = [];
const userIds: string[] = [];

const sent: MailMessage[] = [];
let equipmentSequence = 0;

const recorder: MailTransport = async (message) => {
  sent.push(message);
};

async function makeEquipment(suffix: string) {
  equipmentSequence += 1;
  const equipment = await prisma.equipment.create({
    data: {
      reference: `${RUN}-${suffix}-${equipmentSequence}`,
      designation: `Matériel notification ${suffix}`,
      categoryId,
    },
  });
  equipmentIds.push(equipment.id);
  return equipment;
}

async function makeApprovedLoan(suffix: string, endDate: string, status: "APPROVED" | "PENDING" | "REJECTED" | "RETURNED" = "APPROVED") {
  const equipment = await makeEquipment(suffix);
  const loan = await prisma.loan.create({
    data: {
      equipmentId: equipment.id,
      requesterId,
      startDate: new Date("2027-01-01T00:00:00.000Z"),
      endDate: new Date(`${endDate}T00:00:00.000Z`),
      status,
      validatedById: status === "PENDING" ? null : adminId,
      validatedAt: status === "PENDING" ? null : new Date("2026-12-20T10:00:00.000Z"),
    },
  });
  loanIds.push(loan.id);
  return loan;
}

beforeAll(async () => {
  const requester = await prisma.user.create({
    data: {
      username: `${RUN}-membre`,
      email: `${RUN}-membre@test.local`,
      fullName: "Amine Test LIT-25",
      passwordHash: "not-used",
      role: "MEMBER",
    },
  });
  requesterId = requester.id;
  requesterEmail = requester.email;
  userIds.push(requesterId);

  const admin = await prisma.user.create({
    data: {
      username: `${RUN}-admin`,
      email: `${RUN}-admin@test.local`,
      fullName: "Admin Test LIT-25",
      passwordHash: "not-used",
      role: "ADMIN",
    },
  });
  adminId = admin.id;
  userIds.push(adminId);

  categoryId = (await prisma.category.create({ data: { name: `${RUN}-Catégorie` } })).id;
});

beforeEach(() => {
  sent.length = 0;
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { entityType: "Loan", entityId: { in: loanIds } },
        { entityType: "Equipment", entityId: { in: equipmentIds } },
      ],
    },
  });
  await prisma.loan.deleteMany({ where: { id: { in: loanIds } } });
  await prisma.equipment.deleteMany({ where: { id: { in: equipmentIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.category.deleteMany({ where: { id: categoryId } });
  await prisma.$disconnect();
});

describe("LIT-25 — email de décision d'emprunt", () => {
  it("envoie un email au demandeur quand la demande est validée", async () => {
    const equipment = await makeEquipment("VALIDE");
    const loan = await requestLoan(
      { equipmentId: equipment.id, startDate: "2027-02-01", endDate: "2027-02-03" },
      requesterId,
    );
    loanIds.push(loan.id);

    const approved = await approveLoan(loan.id, adminId, { mailTransport: recorder });

    expect(approved.status).toBe("APPROVED");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(requesterEmail);
    expect(sent[0]?.subject).toContain("validée");
    expect(sent[0]?.subject).toContain(equipment.reference);
    expect(sent[0]?.text).toContain("Amine Test LIT-25");
    expect(sent[0]?.text).toContain(equipment.designation);
    expect(sent[0]?.text).toContain(equipment.reference);
    expect(sent[0]?.text).toContain("01/02/2027");
    expect(sent[0]?.text).toContain("03/02/2027");
  });

  it("envoie un email au demandeur quand la demande est refusée, avec le motif", async () => {
    const equipment = await makeEquipment("REFUSE");
    const loan = await requestLoan(
      { equipmentId: equipment.id, startDate: "2027-02-10", endDate: "2027-02-12" },
      requesterId,
    );
    loanIds.push(loan.id);

    const rejected = await rejectLoan(loan.id, adminId, "Matériel réservé au projet.", {
      mailTransport: recorder,
    });

    expect(rejected.status).toBe("REJECTED");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(requesterEmail);
    expect(sent[0]?.subject).toContain("refusée");
    expect(sent[0]?.text).toContain("Matériel réservé au projet.");
    expect(sent[0]?.text).toContain(equipment.designation);
  });

  it("n'annule pas la décision si l'envoi de l'email échoue", async () => {
    const equipment = await makeEquipment("PANNE");
    const loan = await requestLoan(
      { equipmentId: equipment.id, startDate: "2027-02-20", endDate: "2027-02-22" },
      requesterId,
    );
    loanIds.push(loan.id);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const approved = await approveLoan(loan.id, adminId, {
      mailTransport: async () => {
        throw new Error("SMTP indisponible");
      },
    });

    expect(approved.status).toBe("APPROVED");
    const stored = await prisma.loan.findUnique({ where: { id: loan.id } });
    expect(stored?.status).toBe("APPROVED");
    consoleError.mockRestore();
  });
});

describe("LIT-25 — rappel de retour en retard", () => {
  it("envoie un rappel le lendemain de l'échéance, une seule fois", async () => {
    // Dates en 2020 : les emprunts des autres tests (2026-2027) ne sont pas
    // encore en retard à cette date, ce qui isole le compteur.
    const loan = await makeApprovedLoan("RETARD", "2020-06-03");
    const now = new Date("2020-06-04T08:00:00.000Z");

    const first = await sendOverdueReminders({ now, transport: recorder });

    expect(first).toEqual({ sent: 1, failed: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(requesterEmail);
    expect(sent[0]?.subject).toContain("Retour en retard");
    expect(sent[0]?.text).toContain("03/06/2020");
    expect(sent[0]?.text).toContain("Amine Test LIT-25");

    const stored = await prisma.loan.findUnique({ where: { id: loan.id } });
    expect(stored?.overdueReminderSentAt?.toISOString()).toBe(now.toISOString());
    const trace = await prisma.auditLog.findFirst({
      where: { entityType: "Loan", entityId: loan.id, action: "LOAN_OVERDUE_REMINDER" },
    });
    expect(trace).not.toBeNull();

    const second = await sendOverdueReminders({
      now: new Date("2020-06-05T08:00:00.000Z"),
      transport: recorder,
    });
    expect(second).toEqual({ sent: 0, failed: 0 });
    expect(sent).toHaveLength(1);
  });

  it("ne rappelle ni le jour de l'échéance ni avant", async () => {
    const loan = await makeApprovedLoan("ECHUANCE", "2020-07-10");

    const before = await sendOverdueReminders({
      now: new Date("2020-07-09T23:00:00.000Z"),
      transport: recorder,
    });
    const dueDay = await sendOverdueReminders({
      now: new Date("2020-07-10T23:59:00.000Z"),
      transport: recorder,
    });

    expect(before).toEqual({ sent: 0, failed: 0 });
    expect(dueDay).toEqual({ sent: 0, failed: 0 });
    expect(sent).toHaveLength(0);
    const stored = await prisma.loan.findUnique({ where: { id: loan.id } });
    expect(stored?.overdueReminderSentAt).toBeNull();

    const nextDay = await sendOverdueReminders({
      now: new Date("2020-07-11T00:00:00.000Z"),
      transport: recorder,
    });
    expect(nextDay).toEqual({ sent: 1, failed: 0 });
  });

  it("ne rappelle que les emprunts validés non rendus", async () => {
    await makeApprovedLoan("EN-ATTENTE", "2020-08-01", "PENDING");
    await makeApprovedLoan("REFUSE", "2020-08-01", "REJECTED");
    const returned = await makeApprovedLoan("RENDU", "2020-08-01", "RETURNED");

    const result = await sendOverdueReminders({
      now: new Date("2020-08-03T09:00:00.000Z"),
      transport: recorder,
    });

    expect(result).toEqual({ sent: 0, failed: 0 });
    expect(sent).toHaveLength(0);
    const stored = await prisma.loan.findUnique({ where: { id: returned.id } });
    expect(stored?.overdueReminderSentAt).toBeNull();
  });

  it("laisse le rappel à refaire si l'envoi échoue", async () => {
    const loan = await makeApprovedLoan("ECHEC", "2020-09-03");
    const now = new Date("2020-09-04T08:00:00.000Z");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const failed = await sendOverdueReminders({
      now,
      transport: async () => {
        throw new Error("SMTP indisponible");
      },
    });

    expect(failed).toEqual({ sent: 0, failed: 1 });
    const afterFailure = await prisma.loan.findUnique({ where: { id: loan.id } });
    expect(afterFailure?.overdueReminderSentAt).toBeNull();

    const retried = await sendOverdueReminders({ now, transport: recorder });
    expect(retried).toEqual({ sent: 1, failed: 0 });
    const afterRetry = await prisma.loan.findUnique({ where: { id: loan.id } });
    expect(afterRetry?.overdueReminderSentAt?.toISOString()).toBe(now.toISOString());
    consoleError.mockRestore();
  });
});
