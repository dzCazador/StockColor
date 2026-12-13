-- Anulación de movimientos: self-relación en LedgerEntry y remoción de RESTRUCTURE.
-- No hay filas en LedgerEntry todavía; se recrea el enum de forma segura.

ALTER TYPE "LedgerEntryType" RENAME TO "LedgerEntryType_old";
CREATE TYPE "LedgerEntryType" AS ENUM ('COMPRA', 'PAGO', 'AJUSTE');
ALTER TABLE "LedgerEntry"
  ALTER COLUMN "tipo" TYPE "LedgerEntryType"
  USING "tipo"::text::"LedgerEntryType";
DROP TYPE "LedgerEntryType_old";

ALTER TABLE "LedgerEntry" ADD COLUMN "anulacionDeId" TEXT;

CREATE UNIQUE INDEX "LedgerEntry_anulacionDeId_key" ON "LedgerEntry"("anulacionDeId");

ALTER TABLE "LedgerEntry"
  ADD CONSTRAINT "LedgerEntry_anulacionDeId_fkey"
  FOREIGN KEY ("anulacionDeId") REFERENCES "LedgerEntry"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
