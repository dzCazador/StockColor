# Feature: stock-productos

## Objetivo

Dar a la titular control real del stock del salón: qué productos y variantes hay, cuánto queda, cuánto quiere tener, qué falta comprar y dejar trazabilidad de cada entrada, salida y ajuste. Catálogo inicial Framesi (tinturas por color y oxidantes por volumen).

## Problema

Hoy el stock vive en la cabeza de la titular o en una planilla. No hay forma confiable de saber faltantes ni de auditar por qué un número cambió. Sin trazabilidad, un conteo mal cargado rompe la confianza en el inventario.

## Por qué

El stock es la otra mitad del negocio (además de las cuentas corrientes ya publicadas). El valor está en el faltante accionable (`stockDeseado - stockActual`) y en que todo cambio sea un movimiento auditable, nunca una edición silenciosa de un número.

## Alcance v1

- Catálogo de productos y variantes (tinturas por color, oxidantes por volumen, productos simples).
- `stockActual` y `stockDeseado` por variante.
- Movimientos de stock auditados: entrada, salida, ajuste.
- Cálculo de faltante y pantalla de reposición con export CSV.
- Seed del catálogo Framesi Glamour (tonos) + oxidantes (5, 10, 20, 30, 40).

Fuera de v1: órdenes de compra a proveedor, costo/promedio, lotes/vencimientos, código de barras, múltiples depósitos, descuento automático desde comprobantes (se cablea cuando exista el módulo de comprobantes/importación).

## Estado actual (reusar, no recrear)

- `Product`, `ProductVariant`, `StockMovement` y los enums `StockMovementType`/`StockMovementReason` ya existen en `backend/prisma/schema.prisma`.
- La migración inicial `20261212000000_init` ya incluye el índice único `ProductVariant(productoId, color, volumen) NULLS NOT DISTINCT`.
- Placeholders de frontend: `(app)/stock/page.tsx`, `(app)/stock/detalle/page.tsx` (lee `?id=<productoId>`), `(app)/stock/movimiento/page.tsx` (lee `?varianteId=`), `(app)/reposicion/page.tsx`.
- Formateo de moneda/fecha ya existe en `frontend/app/services/format.ts`; reusar.

## Reglas de negocio

- `stockActual` es materializado; la fuente de verdad es `SUM(StockMovement.cantidad)`. Deben coincidir.
- `stockDeseado` es el objetivo de reposición. Faltante = `max(0, stockDeseado - stockActual)`.
- **Nunca stock negativo**: si un movimiento deja `stockActual < 0`, se rechaza con `409 STOCK_INSUFICIENTE` y no se crea nada.
- Todo cambio de stock crea un `StockMovement` y actualiza `stockActual` en la MISMA transacción, con `AuditLog` (entidad `StockMovement`).
- `stockActual` NO se edita directo: se cambia con un movimiento (entrada/salida/ajuste). Los `PATCH` de variante solo tocan `stockDeseado`, `activo`, `sku`.
- Movimientos inmutables: no se borran ni se editan.
- `cantidad` se recibe en valor absoluto > 0; el signo lo aplica el servidor según `tipo` (`ENTRADA` +, `SALIDA` -, `AJUSTE` según `direccion` `SUMA|RESTA`).
- Fechas de negocio en zona de operación (`America/Argentina/Buenos_Aires`), reusando `backend/src/common/fechas.ts`.

## Contrato de API (alinear `odd/09-api.md`)

- `GET /api/productos?q=&categoria=&activo=&soloFaltante=&limit=&offset=` → productos con variantes (cada variante: `stockActual`, `stockDeseado`, `faltante`, `activo`, `sku`, `color`, `volumen`).
- `POST /api/productos` `{ nombre, marca?, categoria }`.
- `GET /api/productos/:id` → producto + variantes.
- `PATCH /api/productos/:id` `{ nombre?, marca?, categoria?, activo? }`.
- `POST /api/productos/:id/variantes` `{ color?, volumen?, sku?, stockDeseado? }`. `stockActual` arranca en 0; el stock inicial se carga con un movimiento.
- `PATCH /api/variantes/:id` `{ stockDeseado?, activo?, sku? }`.
- `GET /api/variantes/:id/movimientos?limit=&offset=` → historial de la variante.
- `GET /api/stock/movimientos?varianteId=&tipo=&motivo=&desde=&hasta=&limit=&offset=` → histórico global.
- `POST /api/stock/movimientos` `{ varianteId, tipo, cantidad, motivo, direccion? (AJUSTE), comprobanteId?, nota? }`.
- `GET /api/reposicion?marca=&categoria=&limit=&offset=` → variantes con faltante > 0.
- `GET /api/reposicion/export` → CSV `marca,categoria,producto,variante,stock_actual,stock_deseado,faltante`, archivo `reposicion-YYYY-MM-DD.csv`.

## Códigos de error

- `STOCK_INSUFICIENTE` (409) — el movimiento dejaría stock negativo.
- `DUPLICATE_VARIANT` (409) — combinación `(productoId, color, volumen)` ya existe. **Nuevo**: agregarlo a `odd/09-api.md`.
- `INVALID_AMOUNT` (422) — `cantidad <= 0` o más de 2 decimales.
- `VALIDATION_ERROR` (400), `NOT_FOUND` (404), `FORBIDDEN` (403) — reusar los existentes.

## Ruta de implementación (ODD)

- T-01: delegated direct (writer backend).
- T-02: delegated direct (writer backend, secuencial).
- T-03: delegated direct (writer backend).
- T-04: delegated direct (writer frontend).
- T-05: per-action (script de seed) + verificación inline.
- T-06: per-action (smoke/builds) + verificación independiente + inline (cierre).
- T-07: delegated direct (writer frontend).
- T-08: delegated direct (writer backend) + migración aplicada inline.
- T-09: delegated direct (writer backend, luego writer frontend) + migración/seed inline.

## Pronóstico de entrega

~2.500–3.200 líneas (backend + frontend + seed). Supera 400: estrategia del proyecto `exception-ok`, unidades de trabajo sobre `main` con commits separados y un push al cerrar la feature. Límites de slice = los commits de cada tarea.

## Checklist

- [x] T-01 Backend productos y variantes: módulo `stock`, DTOs, service, controller; `GET/POST /api/productos`, `GET/PATCH /api/productos/:id`, `POST /api/productos/:id/variantes`, `PATCH /api/variantes/:id`; faltante calculado; unicidad `NULLS NOT DISTINCT` mapeada a `DUPLICATE_VARIANT`; auditoría CREAR/MODIFICAR. Ruta: delegated direct. Evidencia: 6 endpoints, `stockActual=0` al crear y nunca editable por DTO, `DUPLICATE_VARIANT` en P2002, build+lint PASS, readback estructural PASS (commit `e53b006`).
- [x] T-02 Backend movimientos de stock: `POST /api/stock/movimientos` con signo por tipo/dirección, transacción movimiento+`stockActual`, bloqueo `STOCK_INSUFICIENTE`, `AuditLog`; `GET /api/stock/movimientos` y `GET /api/variantes/:id/movimientos` con filtros y paginación. Ruta: delegated direct. Evidencia: `cantidad` firmada persistida y `stockActual` actualizado con el mismo delta en una transacción; `409 STOCK_INSUFICIENTE` antes de escribir si queda negativo; `GET /api/variantes/:id` agregado para el formulario de movimiento; build+lint PASS, readback PASS (commit `667cf68`).
- [x] T-03 Backend reposición y CSV: `GET /api/reposicion` (faltante > 0) y `GET /api/reposicion/export` (CSV con fecha de operación). Ruta: delegated direct. Evidencia: `ReposicionController`, excluye variantes/productos inactivos, filtros `marca`/`categoria`, CSV con BOM UTF-8, header exacto y `Content-Disposition: reposicion-YYYY-MM-DD.csv` con fecha Argentina; build+lint PASS, readback PASS (commit `fa96cf8`).
- [x] T-04 Frontend stock: `services/stock.ts` + descarga CSV; `/stock` (listado por variante, filtros, alta producto/variante, editar variante), `/stock/detalle?id=` (producto + variantes + historial + registrar movimiento), `/stock/movimiento?varianteId=` (con stock resultante estimado y bloqueo negativo), `/reposicion` (faltantes agrupados por marca + export). Ruta: delegated direct. Evidencia: `next build` con export estático (16/16 páginas, rutas de stock `○`), `eslint` PASS, spot check del orquestador PASS (commit `f4951b5` servicio + `e8f819f` pantallas).
- [x] T-05 Seed catálogo Framesi: script idempotente con `FRAMCOLOR GLAMOUR` (tonos de `06`) + `Oxidante Framesi` (5/10/20/30/40), `stockActual=0`, `stockDeseado=0`; reporta conteos. Verificar el total de tonos contra `06` (el título dice 86; el listado enumerado debe reconciliarse). Ruta: per-action. Evidencia: `npm run catalogo:seed` → 92 tonos + 5 oxidantes creados; segunda corrida 0 creados / 97 existentes (idempotente, no resetea stock); total 92 vs 86 declarado queda avisado (commit `cc49500`).
- [x] T-06 Verificación: builds/lint/tsc, smoke local con Supabase (entrada/salida/ajuste, `STOCK_INSUFICIENTE`, faltante, CSV, conciliación `SUM(StockMovement.cantidad) == stockActual`, `DUPLICATE_VARIANT`), limpieza de datos de prueba, verificación independiente del diff, commits y push. Ruta: per-action + inline. Evidencia: smoke **25/25 PASS** contra API local (puerto 4100) + Supabase con admin temporal; limpieza verificada (`0` productos `SMOKE-T06`); verificación independiente en curso.
- [x] T-07 Pedido de reposición (solo frontend): en `/reposicion`, cada línea muestra actual/deseado/faltante (read-only) y una **cantidad a pedir** editable que arranca en el faltante y NO se persiste. Por grupo de marca, "Generar pedido" abre un documento con las líneas de cantidad > 0, fecha de negocio argentina y total de unidades, con salidas: copiar texto para WhatsApp, imprimir y CSV del pedido generado en el navegador. Sin backend ni tablas nuevas. Ruta: delegated direct (writer frontend). Evidencia: build/lint PASS; commit `c4a5595`.
- [x] T-08 Stock en enteros: `ProductVariant.stockActual`, `ProductVariant.stockDeseado` y `StockMovement.cantidad` pasan de `Decimal(12,2)` a `Int`; migración `20261214120000_stock_enteros` aplicada a Supabase; validación `INVALID_AMOUNT` (422) deja de aceptar decimales; payloads y CSV en números; frontend tipa y muestra enteros. Ruta: delegated direct + migración inline. Evidencia: `prisma validate`/`generate`/build/lint PASS; tipos en DB `integer`; smoke 29/29 PASS (incluye 1.5 y 3 dec. rechazados); commits `f1851fe`, `36f51f6`.
- [x] T-09 Precio por producto: `Product.precio Decimal(12,2)` obligatorio (ARS), editable desde la UI; `DECOLORANTE` agregado al enum de categorías; `DECOLOR B` sembrado con $47.000. Ruta: delegated direct (backend + frontend). Evidencia: migraciones `20261214130000_producto_precio` y `20261214140000_categoria_decolorante` aplicadas; guard SQL aborta si queda producto sin precio; `precio` string con 2 decimales en todos los reads; `422 INVALID_AMOUNT` en 0/negativo/3 decimales/null y `400 VALIDATION_ERROR` si falta; commits `50cda66`, `6d7f99c`, `36f51f6`.

## Criterios de aceptación

1. `GET /api/productos` devuelve productos con variantes, `stockActual`, `stockDeseado` y `faltante`.
2. Crear producto y variantes respeta unicidad `(productoId, color, volumen)` con `NULLS NOT DISTINCT`; duplicado → `DUPLICATE_VARIANT`.
3. `POST /api/stock/movimientos` aplica el signo correcto y actualiza `stockActual` en la misma transacción.
4. Una salida/ajuste que deja stock negativo falla con `STOCK_INSUFICIENTE` sin crear movimiento.
5. `stockActual` coincide con `SUM(StockMovement.cantidad)` por variante.
6. Reposición devuelve solo variantes con `faltante = max(0, stockDeseado - stockActual) > 0` y el CSV respeta el encabezado.
7. La UI permite listar, filtrar, crear producto/variante, editar `stockDeseado`, registrar movimientos y exportar reposición.
8. Builds y lint limpios; smoke con datos reales y limpieza posterior.
9. Commits por unidad, sin atribución de IA.

## Progress

Creada el 2026-12-13.

- T-01 completada y commiteada (`e53b006 feat(stock): add products and variants with stock and shortfall`). Módulo `stock` con `ProductosController` (`api/productos`) y `VariantesController` (`api/variantes`), `StockService` transaccional con auditoría. Faltante `max(0, stockDeseado - stockActual)`; `stockActual` arranca en 0 y no se edita por DTO; duplicado de variante → `409 DUPLICATE_VARIANT`.
- T-02 completada y commiteada (`667cf68 feat(stock): add stock movements with signed quantity and negative block`). `StockMovimientosController` (`api/stock/movimientos`) y ampliación de `VariantesController` (`GET /api/variantes/:id`, `GET /api/variantes/:id/movimientos`). Movimiento transaccional: `cantidad` firmada (ENTRADA +, SALIDA -, AJUSTE por `direccion`), update de `stockActual`, `AuditLog`; `409 STOCK_INSUFICIENTE` sin escritura si deja negativo.
- T-03 completada y commiteada (`fa96cf8 feat(stock): add replenishment list and CSV export`). `ReposicionController` (`api/reposicion`, `api/reposicion/export`). Solo faltante > 0, variantes y productos activos, filtros marca/categoría, CSV crudo con BOM y fecha de negocio argentina. Riesgo residual: filtrado en memoria por comparación entre columnas.
- T-04 completada y commiteada (`f4951b5` servicio + `e8f819f` pantallas). `services/stock.ts` con 11 operaciones y descarga CSV por `fetch` crudo (Bearer, redirect en 401, filename de `Content-Disposition`). Cuatro pantallas: listado plano por variante con filtros y diálogos de alta/edición, detalle con historial paginado, movimiento con estimación en vivo y bloqueo de negativo, reposición agrupada por marca con export. `stockActual` siempre read-only.
- T-05 completada y commiteada (`cc49500 feat(stock): add idempotent Framesi catalog seed`). `backend/scripts/seed-catalogo.mjs` + `npm run catalogo:seed`. Sembró 92 tonos + 5 oxidantes en Supabase; segunda corrida no creó nada. No resetea stock de variantes existentes.
- T-06 completada. Smoke end-to-end **25/25 PASS** contra Supabase: signos, transacción, `STOCK_INSUFICIENTE`, `DUPLICATE_VARIANT`, `INVALID_AMOUNT`, whitelist de `stockActual`, exclusión de inactivos en reposición, CSV con BOM/header/filename y conciliación exacta `SUM(StockMovement.cantidad) == stockActual`. Datos de prueba y admin temporal eliminados.
- T-07 completada y commiteada (`c4a5595 feat(reposicion): add order quantity and supplier order outputs`). Cantidad a pedir local (inicia en faltante, se resetea al recargar), pedido por marca con fecha de negocio AR, total de unidades, copiar WhatsApp, imprimir ventana limpia y CSV `pedido-<marca>-<YYYY-MM-DD>.csv` con BOM.
- T-08 completada y commiteada. Columnas de stock y `cantidad` en `Int` (migración aplicada y verificada en Supabase: `data_type = integer`). Precondición verificada antes de migrar: 97 variantes en 0, 0 movimientos, 0 filas con parte decimal. El writer mantuvo `@IsNumber` en los DTO en vez de `@IsInt`/`@Min` porque el `ValidationPipe` global no tiene `exceptionFactory` y habría devuelto 400 sin `code`, rompiendo `INVALID_AMOUNT`. Nota: `odd/04-modelo-de-datos.md` sigue documentando `Decimal(12,2)` (desactualizado).
- T-09 completada y commiteada. `precio` obligatorio en `Product` (no en variantes), `DECOLORANTE` como categoría y `DECOLOR B` en el seed. El cliente de Prisma tuvo que regenerarse (`npx prisma generate`) antes de correr el seed, porque el enum nuevo no llegaba al client generado. Precios en Supabase: FRAMCOLOR GLAMOUR $9.400, Oxidante Framesi $16.000, DECOLOR B $47.000.

## Verification evidence

- T-01: `npm run build` (backend) PASS; `npm run lint` (backend) PASS; spot check de build por el orquestador PASS; readback estructural del `StockService`/controllers PASS.
- T-02: `npm run build` (backend) PASS; `npm run lint` (backend) PASS; spot check de build por el orquestador PASS; readback del alta transaccional (`calcularCantidadFirmada`, chequeo `nuevoStock < 0`, `STOCK_INSUFICIENTE` antes de escribir) PASS.
- T-03: `npm run build` (backend) PASS (tras corregir el tipo de `volumen` a `number | null`); `npm run lint` (backend) PASS; spot check de build PASS; readback del CSV (header, BOM, escapado, `hoyOperacion`) y del filtro de reposición PASS.
- T-04: `npm run build` (frontend) PASS con export estático 16/16 y rutas de stock prerenderizadas; `npm run lint` (frontend) PASS; spot check del orquestador PASS; readback de `descargarReposicionCsv` (auth, 401, blob, filename), validación de 2 decimales y bloqueo de stock negativo PASS.
- T-05: `npm run catalogo:seed` (backend) → `92` tonos + `5` oxidantes creados en Supabase; segunda corrida `0` creados / `97` existentes; aviso de reconciliación `92 vs 86` emitido.
- T-06: `npm run build` (backend) PASS; `GET /api/health` 200 (`database: ok`); smoke `25/25 PASS` (script temporal ejecutado con `node --env-file=.env`, borrado al final); limpieza `movements=4, variants=1, products=1, users=1, auditLogs=11`, `remainingSmokeProducts=0`; `git status` limpio.
- T-08: `npx prisma validate` PASS; `npx prisma generate` PASS; `npm run build` (backend) PASS; `npm run lint` (backend) PASS (`oxlint`); `prisma migrate deploy` aplicado; `information_schema.columns` → `stockActual`, `stockDeseado`, `cantidad` = `integer`; `npm run build`/`npm run lint` (frontend) PASS (16/16 páginas).
- T-09: `npx prisma validate`/`generate` PASS; `npm run build`/`lint` backend PASS; `npm run build`/`lint` frontend PASS; migraciones aplicadas (enum `ProductCategory` incluye `DECOLORANTE`); `npm run catalogo:seed` idempotente con `DECOLOR B` creado; smoke de precio **29/29 PASS** contra API local + Supabase (precios 9400.00/16000.00/47000.00, PATCH de precio y restauración, 0/negativo/3 decimales/null → 422 `INVALID_AMOUNT`, alta sin precio → 400 `VALIDATION_ERROR`, alta válida 201, variante/movimiento enteros, `1.5` rechazado, reposición numérica, 401 sin token); limpieza verificada (`productos=3, variantes=98, movimientos=0, usuarios=1, productosSmoke=0`).

## Open risks

- **Catálogo del seed (decisión tomada)**: `odd/06` declara 86 tonos pero enumera 92. Además, el PDF 2026 (`doc/FRAMCOLOR GLAMOUR  2026.pdf`) contradice al menos un grupo: página 9 (texto vectorial real) dice `Cool Natural = 4.16, 6.16, 7.16`, mientras el doc lista `5.61, 6.61, 7.61, 8.61`; y la página 3 (OCR) muestra `4.46 5.46 6.46 7.46 8.46 9.46` para Irish, donde el doc lista solo 4. Las páginas 2–8 del PDF son imágenes raster y el OCR no es confiable para reconstruir el catálogo. **Decisión del usuario: sembrar los 92 tonos de `odd/06` tal cual** y corregir desde la UI si algún código no coincide. Un color mal sembrado no es editable (`PATCH /variantes/:id` solo toca `stockDeseado`, `activo`, `sku`): se corrige creando la variante correcta y desactivando la errónea.
- El descuento automático de stock por venta (`ReceiptItem.varianteId`) queda para la feature de comprobantes/importación; acá solo se cubre el movimiento manual con `motivo=VENTA`.
- `stockActual` directo está deshabilitado a propósito (solo vía movimiento) para no romper la conciliación.
- Si el catálogo crece mucho, `GET /api/productos` con variantes anidadas puede necesitar shape por variante o paginación server-side; v1 con decenas de variantes.

## Next step

T-08 (enteros) y T-09 (precio + `DECOLORANTE` + `DECOLOR B`) completas, verificadas y pusheadas (`dae19c0..36f51f6`). Feature de stock cerrada en v1. Pendientes menores conocidos: `odd/04-modelo-de-datos.md` sigue con `Decimal(12,2)`; should-fix de la verificación independiente (filtro `desde/hasta` por día de negocio argentino, placeholder que promete SKU, duplicación de diálogos de variante, exports muertos, revoke del object URL del CSV, CORS `exposedHeaders`). Siguiente feature: importación de planilla (`odd/07-importacion-planilla.md`, fuente `doc/Peluqueras.xls`).
