-- Columna importKey en LedgerEntry: clave estable para importación idempotente.
-- Se permite NULL para filas existentes; las filas nuevas importadas deben proveer un valor único.
ALTER TABLE "LedgerEntry" ADD COLUMN "importKey" VARCHAR(255);

-- Índice único (Prisma lo traduce como UNIQUE; a aquí no hay duplicados esperados).
CREATE UNIQUE INDEX "LedgerEntry_importKey_key" ON "LedgerEntry"("importKey") WHERE "importKey" IS NOT NULL;