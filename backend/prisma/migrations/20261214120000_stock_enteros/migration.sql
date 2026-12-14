-- Stock en enteros: stockActual, stockDeseado y StockMovement.cantidad pasan a INTEGER.
-- Verificado antes: no hay filas con parte decimal ni movimientos registrados.
ALTER TABLE "ProductVariant" ALTER COLUMN "stockActual" DROP DEFAULT;
ALTER TABLE "ProductVariant" ALTER COLUMN "stockDeseado" DROP DEFAULT;
ALTER TABLE "ProductVariant" ALTER COLUMN "stockActual" TYPE INTEGER USING trunc("stockActual")::integer;
ALTER TABLE "ProductVariant" ALTER COLUMN "stockDeseado" TYPE INTEGER USING trunc("stockDeseado")::integer;
ALTER TABLE "ProductVariant" ALTER COLUMN "stockActual" SET DEFAULT 0;
ALTER TABLE "ProductVariant" ALTER COLUMN "stockDeseado" SET DEFAULT 0;
ALTER TABLE "StockMovement" ALTER COLUMN "cantidad" TYPE INTEGER USING trunc("cantidad")::integer;
