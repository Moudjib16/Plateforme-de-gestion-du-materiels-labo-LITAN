import { audit } from "@/lib/audit";
import { emailTexts } from "@/lib/i18n/fr";
import { sendMail, type MailMessage, type MailTransport } from "@/lib/mail";
import { prisma } from "@/lib/prisma";

/**
 * LIT-25 : emails transactionnels d'emprunt.
 * - décision (validation ou refus) : envoyée après la transaction métier, un
 *   échec SMTP n'annule jamais la décision ;
 * - rappel de retard : envoyé une seule fois le lendemain de l'échéance, puis
 *   marqué par `Loan.overdueReminderSentAt` dans la même transaction que l'audit.
 */
export type LoanDecision = "APPROVED" | "REJECTED";

export type LoanDecisionNotification = {
  loanId: string;
  decision: LoanDecision;
  requesterEmail: string;
  requesterName: string;
  equipmentDesignation: string;
  equipmentReference: string;
  startDate: Date;
  endDate: Date;
  rejectReason?: string | null;
};

export type OverdueReminderNotification = {
  loanId: string;
  requesterEmail: string;
  requesterName: string;
  equipmentDesignation: string;
  equipmentReference: string;
  endDate: Date;
};

export type OverdueReminderSummary = {
  sent: number;
  failed: number;
};

const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "UTC",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function formatDay(value: Date) {
  return dayFormat.format(value);
}

function formatPeriod(startDate: Date, endDate: Date) {
  return `du ${formatDay(startDate)} au ${formatDay(endDate)}`;
}

export function buildLoanDecisionEmail(input: LoanDecisionNotification): MailMessage {
  const dates = formatPeriod(input.startDate, input.endDate);
  const greeting = emailTexts.greeting(input.requesterName);
  const body =
    input.decision === "APPROVED"
      ? emailTexts.approvedBody(
          input.equipmentDesignation,
          input.equipmentReference,
          dates,
        )
      : emailTexts.rejectedBody(
          input.equipmentDesignation,
          input.equipmentReference,
          dates,
          input.rejectReason ?? "",
        );
  return {
    to: input.requesterEmail,
    subject:
      input.decision === "APPROVED"
        ? emailTexts.approvedSubject(input.equipmentReference)
        : emailTexts.rejectedSubject(input.equipmentReference),
    text: `${greeting}\n\n${body}\n\n${emailTexts.signature}`,
  };
}

export function buildOverdueReminderEmail(input: OverdueReminderNotification): MailMessage {
  const greeting = emailTexts.greeting(input.requesterName);
  const body = emailTexts.overdueBody(
    input.equipmentDesignation,
    input.equipmentReference,
    formatDay(input.endDate),
  );
  return {
    to: input.requesterEmail,
    subject: emailTexts.overdueSubject(input.equipmentReference),
    text: `${greeting}\n\n${body}\n\n${emailTexts.signature}`,
  };
}

export async function notifyLoanDecision(
  input: LoanDecisionNotification,
  transport?: MailTransport,
) {
  try {
    await sendMail(buildLoanDecisionEmail(input), transport);
  } catch (error) {
    console.error(
      `[mail] Échec de l'envoi de l'email de décision pour l'emprunt ${input.loanId}`,
      error,
    );
  }
}

export function startOfUtcDay(value: Date) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

/**
 * Envoie les rappels de retard dus à la date `now` (par défaut maintenant).
 * Un emprunt validé est en retard dès que `endDate` est antérieure au jour UTC
 * courant : le rappel part donc le lendemain de l'échéance, pas le jour même.
 * Chaque emprunt est verrouillé et relu dans la transaction pour qu'un double
 * déclenchement (cron + admin) n'envoie qu'un seul email.
 */
export async function sendOverdueReminders(
  options: { now?: Date; transport?: MailTransport } = {},
): Promise<OverdueReminderSummary> {
  const now = options.now ?? new Date();
  const today = startOfUtcDay(now);

  const candidates = await prisma.loan.findMany({
    where: {
      status: "APPROVED",
      endDate: { lt: today },
      overdueReminderSentAt: null,
    },
    orderBy: { id: "asc" },
    select: { id: true },
  });

  let sent = 0;
  let failed = 0;

  for (const candidate of candidates) {
    try {
      const didSend = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Loan" WHERE "id" = ${candidate.id} FOR UPDATE
        `;
        if (locked.length === 0) return false;

        const loan = await tx.loan.findUnique({
          where: { id: candidate.id },
          select: {
            id: true,
            status: true,
            requesterId: true,
            endDate: true,
            overdueReminderSentAt: true,
            requester: { select: { email: true, fullName: true } },
            equipment: { select: { reference: true, designation: true } },
          },
        });
        if (
          !loan ||
          loan.status !== "APPROVED" ||
          loan.overdueReminderSentAt !== null ||
          loan.endDate >= today
        ) {
          return false;
        }

        await sendMail(
          buildOverdueReminderEmail({
            loanId: loan.id,
            requesterEmail: loan.requester.email,
            requesterName: loan.requester.fullName,
            equipmentDesignation: loan.equipment.designation,
            equipmentReference: loan.equipment.reference,
            endDate: loan.endDate,
          }),
          options.transport,
        );

        await tx.loan.update({
          where: { id: loan.id },
          data: { overdueReminderSentAt: now },
        });
        await audit(tx, {
          userId: null,
          action: "LOAN_OVERDUE_REMINDER",
          entityType: "Loan",
          entityId: loan.id,
          payload: {
            requesterId: loan.requesterId,
            reference: loan.equipment.reference,
            endDate: loan.endDate.toISOString(),
            sentAt: now.toISOString(),
          },
        });
        return true;
      });
      if (didSend) sent += 1;
    } catch (error) {
      failed += 1;
      console.error(`[mail] Échec du rappel de retard pour l'emprunt ${candidate.id}`, error);
    }
  }

  return { sent, failed };
}
