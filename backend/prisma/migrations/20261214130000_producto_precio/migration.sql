-- Precio obligatorio por producto (ARS). Las variantes no tienen precio propio.
ALTER TABLE "Product" ADD COLUMN "precio" DECIMAL(12,2);

UPDATE "Product" SET "precio" = 9400.00 WHERE "nombre" = 'FRAMCOLOR GLAMOUR' AND "marca" = 'Framesi';
UPDATE "Product" SET "precio" = 16000.00 WHERE "nombre" = 'Oxidante Framesi' AND "marca" = 'Framesi';

-- Aborta si queda algún producto sin precio: no se debe inventar un valor.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Product" WHERE "precio" IS NULL) THEN
    RAISE EXCEPTION 'Producto sin precio';
  END IF;
END $$;

ALTER TABLE "Product" ALTER COLUMN "precio" SET NOT NULL;
