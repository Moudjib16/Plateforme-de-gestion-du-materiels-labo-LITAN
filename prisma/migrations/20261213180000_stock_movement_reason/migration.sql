-- LIT-09 : le journal de stock porte son motif (emprunt, retour, casse, réception, ajustement).
CREATE TYPE "MovementReason" AS ENUM ('LOAN', 'RETURN', 'DISPOSAL', 'RECEIPT', 'ADJUSTMENT');

ALTER TABLE "StockMovement" ADD COLUMN "reason" "MovementReason" NOT NULL DEFAULT 'ADJUSTMENT';
