# Decisiones abiertas

Cada punto tiene un **default** que la spec ya usa. Si no se indica lo contrario, se aplica el default. Los puntos marcados como bloqueantes impiden cerrar la tarea indicada.

| # | Decisión | Default | Alternativas | Bloquea |
|---|---|---|---|---|
| 1 | Framework frontend: Next.js static export vs Vite SPA | Next.js 16.3.5 con `output: "export"` servido por Nest (paridad con schoolTracker) | Vite + React SPA; Next SSR (no compatible con Render Free simple) | T-05 |
| 2 | Una sola cuenta vs múltiples usuarios con roles | Una cuenta `ADMIN` (titular) en v1; `CONSULTA` reservado | Crear `CONSULTA` desde v1; múltiples `ADMIN` | T-03 |
| 3 | Conciliación automática de comprobantes contra ledger | No. Comprobantes quedan `IMPORTADO/REVISAR` y se concilian manualmente | Conciliación por total/fecha con tolerancia; vinculación sugerida | Feature futura |
| 4 | Estrategia de importación | Ledger-first (L:O) como fuente de saldo; comprobantes B:J solo respaldo | Importar comprobantes como compras y reconciliar después | T-04 / script importación |
| 5 | Merge de clientas duplicadas (`Roxy` / `Roxana Gutierrez`) | No fusionar automáticamente; cargar según hoja y revisar manualmente | Merge manual con UI; merge en script con tabla de aliases | Importación (resuelta: NO son la misma persona, 2026-12-14) |
| 6 | Clienta en Valores sin hoja (ej. Romy Fuentealba) | **Resuelta por usuario**: toda clienta tiene ledger y hoja de compras (aunque vacíos). Si no hay hoja, se crea la clienta y un `LedgerEntry` de apertura `AJUSTE` por el saldo informado (`origen=IMPORTACION`, concepto "Saldo inicial sin detalle", nota de revisión). Si el ledger importado difiere de Valores, se crea `AJUSTE` de diferencia. Nunca se inventan compras | Ignorar la clienta; crear saldo ficticio sin movimiento | Importación |
| 7 | Ajustes negativos históricos (ej. Cintia -121.670) | Importar como `AJUSTE` con signo negativo y nota | Convertir a pago; ignorar ajuste | Importación |
| 8 | Reestructuraciones (ej. GabyRocha 310.000) | Reestructuración = `COMPRA` con concepto/nota, sin tipo propio | Importar como `COMPRA` con concepto "reestructuración" | Importación |
| 9 | Storage de fotos de comprobantes | Sin storage en v1 | Supabase Storage bucket privado; Google Drive | Fase posterior |
| 10 | Formato de exportación | CSV | PDF; Excel XLSX | T-10 |
| 11 | Recordatorios de deuda por WhatsApp | Fuera de v1 | Plantilla de texto copiable; integración API WhatsApp | Fase posterior |
| 12 | Región/proveedor de base | Supabase Postgres (región más cercana disponible; confirmar antes de crear proyecto) | Render Postgres (descartado en Free por límites/persistencia de estrategia); Supabase región fija | T-04/T-11 |
| 13 | Migraciones | Manuales (`prisma migrate deploy` desde máquina de desarrollo) | Automatizadas en pre-deploy (no disponible en Render Free) | T-04/T-11 |
| 14 | Backups | Manuales (export semanal + antes de migraciones) | Backup administrado pago | Operación |
| 15 | Concurrencia multi-usuario | No prevista en v1 (un único usuario). Última escritura gana; auditoría registra cambios | Bloqueo optimista; cola de operaciones | Feature futura |
| 16 | Nombre del producto | StockColor | Mantener nombre interno distinto en repo/código | T-01 |
| 17 | Stock por variante color/volumen | Una variante por color (tintura) y una por volumen (oxidante); producto simple = una variante única | SKU libre sin estructura; variantes por tono+marca sin normalizar | T-08 |
| 18 | `stockDeseado` como objetivo de reposición | Se guarda por variante; faltante = `max(0, stockDeseado - stockActual)` | Calcular objetivo manualmente fuera del sistema | T-08 |
| 19 | Descuento automático de stock por venta | Si el ítem de comprobante tiene `varianteId`, genera salida de stock transaccional | Descuento manual separado | T-08 |
| 23 | Forma de carga de compra | **Resuelta por usuario (2026-12-14)**: toda compra se carga como remito de productos (líneas con producto/variante + cantidad + precio), no como monto suelto. Al confirmar genera comprobante y movimiento `COMPRA` en el ledger; si el ítem tiene `varianteId`, descuenta stock. | Mantener carga rápida solo-monto | Feature comprobantes |
| 20 | Stock negativo | **Resuelta por usuario (2026-12-14)**: permitido. El stock puede quedar en negativo (remitos y movimientos manuales no se bloquean). | Bloquear con `STOCK_INSUFICIENTE`; permitir negativo y avisar | T-08 |
| 21 | Seed del catálogo Framesi | Cargar desde `doc/FRAMCOLOR GLAMOUR  2026.pdf` (86 tonos) + 5 volúmenes de oxidante | Carga manual completa desde UI | T-08 |
| 22 | Tonos no usados | Se desactivan (`activo=false`), no se borran | Borrado físico | T-08 |

## Confirmaciones ya resueltas

- **Stack**: NestJS 12 + Prisma 5.22 + PostgreSQL Supabase + Next.js 16.3.5 export estático + Tailwind v4, igual a `schoolTracker`.
- **Moneda**: ARS, `Decimal(12,2)`, redondeo half-up a 2 decimales.
- **Modelo contable**: ledger-first; saldo `SUM(importe)`; sin saldo corrido persistido.
- **Toda clienta tiene ledger y hoja de compras** (aunque vacíos). Saldo sin detalle se registra como movimiento de apertura `AJUSTE` auditado (decisión #6 resuelta por usuario).
- **Sin borrado físico** de movimientos: anulación por contraasiento.
- **Comprobantes**: respaldo, no fuente de saldo; no conciliación automática.
- **Auth**: JWT propio + argon2id.
- **Deploy**: Render Free (Oregon) + Supabase, un solo servicio.
- **Sin tests automatizados** generados por agente.
- **Sin impresión**: export CSV.
- **Sin Docker/CI/Vercel** en v1.
- **Datos reales**: `doc/` ignorado por git.
- **Stock**: por variante (color/volumen), con `stockDeseado`, descuento por venta; stock negativo permitido (decisión #20).
- **Compra**: siempre como remito de productos (líneas producto/variante + cantidad + precio) que genera comprobante + movimiento de ledger (decisión #23, 2026-12-14).

## Pendiente

- Confirmar región final de Supabase al crear el proyecto (decisión #12).
- Confirmar si se quiere cuenta `CONSULTA` en v1 o después (decisión #2).
- Confirmar valores iniciales de `stockDeseado` por tono/volumen al cargar el seed (decisión #18).

## Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Duplicados de clientas en importación | Saldos partidos en dos registros | `nombreNormalizado` único + revisión manual de aliases (#5) |
| Desvíos históricos comprobante/ledger | Confusión operativa | Estado `REVISAR`, saldo solo por ledger (#3, #4) |
| Ajuste/compra mal clasificado en importación | Tipo contable incorrecto | Inferencia conservadora + reporte + revisión manual (#7, #8) |
| Pérdida de datos por falta de backup | Pérdida operativa | Backup manual y prueba de restauración (#14) |
| Cold start de Render Free | Demora en primer acceso | Aceptado para v1; evaluar upgrade si molesta |
| Pausa de Supabase Free | App sin base temporalmente | Reactivación manual; uso periódico |
| Stock negativo por carga manual incorrecta | Inconsistencia operativa | Transacción + bloqueo `STOCK_INSUFICIENTE` (#20) |
| Desfase stockActual vs movimientos | Confianza en stock | Regla transaccional + consulta de conciliación (`06`, `04`) |

## Cierre por defaults

Si no hay respuesta del usuario antes de implementar una tarea bloqueada, se aplica el default indicado en la tabla. Las decisiones de producto ya fijadas en este documento no se reabren durante la implementación salvo pedido explícito.
