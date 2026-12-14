# Feature: comprobantes-remito

## Objetivo

Registrar cada compra de una clienta como remito (líneas de producto/variante + cantidad + precio), generando comprobante, movimiento de cuenta corriente y descuento de stock en una sola operación transaccional.

## Problema

Hoy la compra se carga como un movimiento suelto (monto + concepto): no detalla productos, no genera comprobante y no descuenta stock. Eso obliga a cargar el stock por separado y deja sin respaldo la venta.

## Por qué

La titular necesita saber qué se llevó cada clienta, descontar stock en el mismo acto y poder entregar/imprimir un comprobante. Decisión #23: toda compra es remito de productos.

## Alcance v1

- Alta de comprobante/remito para una clienta: líneas con variante (producto), cantidad (entero > 0), precio unitario (default = precio del producto, editable), subtotal/total calculado en servidor.
- Transacción atómica: crea `Receipt` + `ReceiptItem`s + `LedgerEntry` (COMPRA, importe = total, origen MANUAL, comprobanteId) + `StockMovement` por ítem (SALIDA, motivo VENTA, cantidad negativa) y actualiza `stockActual`. Si falta stock => `STOCK_INSUFICIENTE`, sin escritura.
- Listado de comprobantes por clienta y detalle de comprobante.
- Pantalla de nuevo remito (selección de productos/variantes, líneas, total) y vista imprimible del comprobante.
- Pagos y ajustes siguen como movimiento simple.

Fuera de v1: edición/anulación de comprobante, PDF server-side, envío por WhatsApp, fotos/storage, descuento por compras a proveedor.

## Reglas

- `Receipt.total` = suma de líneas (server-side). `LedgerEntry.importe` = total (positivo, COMPRA). `LedgerEntry.comprobanteId` enlaza al receipt.
- Stock: solo variantes activas de productos activos; cantidad entera > 0; no stock negativo.
- Precio unitario decimal(12,2) > 0; cantidad entera > 0.
- Sin borrado físico.
- Auth ADMIN.

## Tareas

- [x] T-01 Backend comprobantes: DTOs, service transaccional (receipt+items+ledger+stock), controller (`POST /api/clientas/:id/comprobantes`, `GET /api/clientas/:id/comprobantes`, `GET /api/comprobantes/:id`). Ruta: inline (worker de fondo falló por límite de uso). Evidencia: `prisma validate` OK, `npm run build` OK, `npm run lint` OK, migración `20261214160000_receipt_confirmado` aplicada.
- [x] T-02 Frontend remito: servicio API, `/comprobantes/nuevo?clienteId=`, selector de productos/variantes, líneas editables, total, confirmación; vista detalle/imprimible `/comprobantes/detalle?id=`. Ruta: inline. Evidencia: `npm run build` OK (rutas `/comprobantes/nuevo` y `/comprobantes/detalle` generadas).
- [x] T-03 Integración UI: desde detalle de clienta acceso a "Nuevo remito" y "Pago / ajuste". Ruta: inline. Evidencia: build OK.
- [~] T-04 Verificación: build/lint/tsc backend+frontend, smoke local (crear remito, saldo, stock descontado, insuficiente), push. Ruta: per-action. Evidencia: build+lint backend OK, build frontend OK. Pendiente: smoke manual contra DB y push.

## Verificación

- Build/lint/tsc verde.
- Crear remito => Receipt+items+LedgerEntry(COMPRA)+StockMovements creados; saldo de clienta sube; stock baja.
- Stock insuficiente => 409 sin escritura parcial.
- Comprobante visible e imprimible.
