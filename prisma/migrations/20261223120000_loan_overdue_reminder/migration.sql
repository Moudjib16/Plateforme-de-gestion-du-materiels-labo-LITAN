-- LIT-25 : date d'envoi du rappel unique de retour en retard.
-- AlterTable
ALTER TABLE "Loan" ADD COLUMN     "overdueReminderSentAt" TIMESTAMP(3);
