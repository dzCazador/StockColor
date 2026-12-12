-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('COMPRA', 'PAGO', 'AJUSTE', 'RESTRUCTURE');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO', 'TARJETA', 'OTRO');

-- CreateEnum
CREATE TYPE "LedgerOrigin" AS ENUM ('MANUAL', 'IMPORTACION');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('IMPORTADO', 'CONCILIADO', 'REVISAR');

-- CreateEnum
CREATE TYPE "ProductCategory" AS ENUM ('TINTURA', 'OXIDANTE', 'TRATAMIENTO', 'ACCESORIO', 'OTRO');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('ENTRADA', 'SALIDA', 'AJUSTE');

-- CreateEnum
CREATE TYPE "StockMovementReason" AS ENUM ('COMPRA_PROVEEDOR', 'VENTA', 'AJUSTE_INVENTARIO', 'DEVOLUCION', 'OTRO');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'CONSULTA');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREAR', 'MODIFICAR', 'ELIMINAR', 'LOGIN', 'IMPORTAR');

-- CreateEnum
CREATE TYPE "ImportStatus" AS ENUM ('PENDIENTE', 'EN_CURSO', 'COMPLETADO', 'FALLIDO');

-- CreateTable
CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "nombreNormalizado" TEXT NOT NULL,
    "alias" TEXT,
    "telefono" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "tipo" "LedgerEntryType" NOT NULL,
    "concepto" TEXT NOT NULL,
    "importe" DECIMAL(12,2) NOT NULL,
    "medioPago" "PaymentMethod",
    "origen" "LedgerOrigin" NOT NULL DEFAULT 'MANUAL',
    "comprobanteId" TEXT,
    "nota" TEXT,
    "creadoPorId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Receipt" (
    "id" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "numero" TEXT,
    "descripcion" TEXT,
    "total" DECIMAL(12,2) NOT NULL,
    "estado" "ReceiptStatus" NOT NULL DEFAULT 'IMPORTADO',
    "origenArchivo" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceiptItem" (
    "id" TEXT NOT NULL,
    "comprobanteId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "codigo" TEXT,
    "descripcion" TEXT NOT NULL,
    "tipoProducto" "ProductCategory",
    "contenido" TEXT,
    "cantidad" DECIMAL(10,2) NOT NULL,
    "valorUnitario" DECIMAL(12,2) NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "descuento" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,
    "varianteId" TEXT,

    CONSTRAINT "ReceiptItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "marca" TEXT,
    "categoria" "ProductCategory" NOT NULL DEFAULT 'OTRO',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "sku" TEXT,
    "color" TEXT,
    "volumen" INTEGER,
    "stockActual" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "stockDeseado" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "varianteId" TEXT NOT NULL,
    "tipo" "StockMovementType" NOT NULL,
    "cantidad" DECIMAL(12,2) NOT NULL,
    "motivo" "StockMovementReason" NOT NULL,
    "comprobanteId" TEXT,
    "nota" TEXT,
    "creadoPorId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "usuario" TEXT NOT NULL,
    "claveHash" TEXT NOT NULL,
    "rol" "UserRole" NOT NULL DEFAULT 'ADMIN',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoLoginAt" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "accion" "AuditAction" NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT,
    "detalle" JSONB,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportRun" (
    "id" TEXT NOT NULL,
    "archivo" TEXT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "estado" "ImportStatus" NOT NULL DEFAULT 'PENDIENTE',
    "filasLeidas" INTEGER NOT NULL DEFAULT 0,
    "filasImportadas" INTEGER NOT NULL DEFAULT 0,
    "errores" JSONB,
    "iniciadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizadoEn" TIMESTAMP(3),

    CONSTRAINT "ImportRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Client_nombreNormalizado_key" ON "Client"("nombreNormalizado");

-- CreateIndex
CREATE INDEX "Client_activo_idx" ON "Client"("activo");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_comprobanteId_key" ON "LedgerEntry"("comprobanteId");

-- CreateIndex
CREATE INDEX "LedgerEntry_clienteId_fecha_idx" ON "LedgerEntry"("clienteId", "fecha");

-- CreateIndex
CREATE INDEX "LedgerEntry_tipo_idx" ON "LedgerEntry"("tipo");

-- CreateIndex
CREATE INDEX "Receipt_clienteId_fecha_idx" ON "Receipt"("clienteId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "ReceiptItem_comprobanteId_orden_key" ON "ReceiptItem"("comprobanteId", "orden");

-- CreateIndex
CREATE INDEX "Product_categoria_activo_idx" ON "Product"("categoria", "activo");

-- CreateIndex
CREATE INDEX "ProductVariant_productoId_idx" ON "ProductVariant"("productoId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_productoId_color_volumen_key" ON "ProductVariant"("productoId", "color", "volumen");

-- CreateIndex
CREATE INDEX "StockMovement_varianteId_creadoEn_idx" ON "StockMovement"("varianteId", "creadoEn");

-- CreateIndex
CREATE UNIQUE INDEX "User_usuario_key" ON "User"("usuario");

-- CreateIndex
CREATE INDEX "AuditLog_creadoEn_idx" ON "AuditLog"("creadoEn");

-- CreateIndex
CREATE INDEX "AuditLog_entidad_entidadId_idx" ON "AuditLog"("entidad", "entidadId");

-- CreateIndex
CREATE INDEX "ImportRun_sha256_idx" ON "ImportRun"("sha256");

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_comprobanteId_fkey" FOREIGN KEY ("comprobanteId") REFERENCES "Receipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceiptItem" ADD CONSTRAINT "ReceiptItem_comprobanteId_fkey" FOREIGN KEY ("comprobanteId") REFERENCES "Receipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReceiptItem" ADD CONSTRAINT "ReceiptItem_varianteId_fkey" FOREIGN KEY ("varianteId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_varianteId_fkey" FOREIGN KEY ("varianteId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_comprobanteId_fkey" FOREIGN KEY ("comprobanteId") REFERENCES "Receipt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Variantes: NULL en color/volumen debe tratarse como igual (PostgreSQL 15+).
-- Prisma no expresa NULLS NOT DISTINCT en el schema; se agrega a mano en la migración.
DROP INDEX "ProductVariant_productoId_color_volumen_key";
CREATE UNIQUE INDEX "ProductVariant_productoId_color_volumen_key"
    ON "ProductVariant"("productoId", "color", "volumen") NULLS NOT DISTINCT;


