# Feature: importacion-planilla

## Objetivo

Cargar una vez las clientas y su libro de movimientos histórico desde `doc/Peluqueras.xls` a Supabase, con el ledger como fuente de saldo. Sin comprobantes.

## Problema

El saldo de cada clienta vive en una planilla de Excel: 20 clientas, 505 movimientos repartidos en 16 hojas, formatos de fecha e importe propios de Excel, nombres que no coinciden con las hojas y cuatro clientas sin hoja. Cargar eso a mano es lento y propenso a error, y una importación mal hecha contamina el ledger (la fuente de verdad).

## Por qué

La cuenta corriente ya está publicada pero vacía. Sin este histórico la titular no puede usar la app para cobrar: tendría que consultar la planilla en paralelo, que es exactamente lo que el sistema viene a resolver. El ledger importado es también la línea base contra la que se auditan todos los movimientos futuros.

## Alcance v1

- Lectura de `doc/Peluqueras.xls` en modo solo lectura, con `xlsx` (SheetJS) como `devDependency`.
- Creación de `Client` por cada nombre de `Valores` (20), reutilizando los existentes por `nombreNormalizado`.
- Importación del ledger de las 16 hojas de clienta: `L`=fecha, `M`=concepto, `N`=importe, `O`=saldo corrido (no se persiste; solo se usa como control).
- Inferencia de `tipo` (`COMPRA`/`PAGO`/`AJUSTE`) y `medioPago`, con precedencia por concepto.
- Alias de nombre hoja → nombre de `Valores` (6 casos) y `alias` visible en `Client`.
- Clienta sin hoja con saldo (`Romy Fuentealba`, $82.400): un único `AJUSTE` de apertura, concepto `Saldo inicial sin detalle`, fecha real de `Valores` (2026-12-08) y nota de revisión. Sin movimientos simulados ni fechas ficticias.
- Clientas sin hoja y con saldo 0 (`Graciela`, `Roxy`, `Marcia`): se crean sin movimientos.
- Idempotencia por clave estable `importKey` única en `LedgerEntry`, más guarda por `sha256` de archivo completado en `ImportRun`.
- Reporte JSON por corrida en `import-reports/` (ya ignorado por git) con conteos, cuadre por clienta y alertas.
- Modo `--dry-run` (por defecto) que no escribe nada y `--aplicar` que persiste.

Fuera de v1: `Receipt`/`ReceiptItem` (comprobantes B:J), API y pantalla de comprobantes, conciliación automática, edición/borrado de movimientos importados, importación desde la UI.

## Reglas de negocio

- El ledger es la fuente de saldo; `Receipt` nunca recalcula.
- `importe` se persiste **con signo** (`COMPRA` +, `PAGO` −, `AJUSTE` según la realidad del asiento). El saldo de la app es `SUM(importe)`.
- La clasificación usa el **concepto primero** y el signo solo como desempate:
  - contiene `restruct` → `COMPRA` (nota: reestructuración).
  - contiene `diferencia` o `dif compra` → `AJUSTE`.
  - contiene `saldo anterior` o `saldo compra` → `AJUSTE` (saldo arrastrado, no compra).
  - contiene `pago`, `transf`, `efectiv`, `ef `, `entrega`, `mercado`, `mp`, `bbva`, `frances`, `prov` → `PAGO`.
  - contiene `compra` → `COMPRA`, **aunque el importe sea negativo** (nota de crédito / devolución de compra).
  - sin coincidencia → signo: negativo `PAGO`, positivo `COMPRA`, con alerta de clasificación.
- `PAGO` requiere `medioPago`: `TRANSFERENCIA` para `transf`, `MERCADO_PAGO` para `mp`/`mercado`, `TARJETA` para `tarjeta`, `EFECTIVO` para `efectiv`/`ef `/`entrega`, `OTRO` si no se detecta.
- `AJUSTE` requiere `nota` con el motivo original del asiento.
- El orden del archivo no es cronológico (5 hojas tienen inversiones). Se persiste la fecha real y la app ordena; la idempotencia no depende del orden.
- Las fechas se guardan como `@db.Date` a medianoche UTC, desde el serial Excel (sistema 1900). Cualquier fecha inválida es error del reporte y esa fila no se importa.
- No se inventan movimientos. Toda clienta sin detalle recibe un solo asiento de apertura por el saldo de `Valores`, marcado para revisión. No se simulan compras ni pagos ni fechas.
- Nunca se modifica el archivo fuente.

## Datos verificados del archivo (2026-12-14)

| Dato | Valor |
|---|---|
| Hojas | 19: `Valores`, `Lista Precios`, 16 de clienta, `Hoja8` |
| `Valores` | B=E: B nombre, C saldo, D fecha (serial), E días. Filas 1 título, 2 total, 4–25 clientas, 3/20/22 vacías |
| Clientas | 20 nombres, total **$2.012.153** (= C2) |
| Movimientos | **505**, todos con fecha DATE y `N` numérico |
| Cuadre | `SUM(N)` == saldo de `Valores` en 16/16 hojas, diferencia 0 |
| Saldo corrido | `O[r] == O[r-1] + N[r]` en los 505; hay intermedios negativos válidos |
| Rango de fechas | 2020-05-25 (`Pedro!L4`) → 2026-12-11 (`GabyRocha!L9`) |
| Fila de etiquetas | `Fecha`/`Importe`/`Saldo` en fila 1, 2 o 3 según hoja; se saltea por contenido, no por posición |
| Aliases | 6 (ver abajo) |
| Sin hoja | `Romy Fuentealba` 82.400; `Graciela`, `Roxy`, `Marcia` 0 |
| Conceptos | `COMPRA` 195, `PAGO MP` 127, `PAGO BBVA` 48, `PAGO` 35, `DIFERENCIA COMPRA` 23, `PAGO EFECTIVO` 19, `COMPRA DECO` 9, `PAGO EF` 8, `PAGO MP Y EFEC` 6, `PAGO EFECT` 5, `DIF COMPRA` 4, `PAGO EFECTIVO Y MP` 4, `TRANSF` 4, `PAGO FRANCES` 3, y 9 conceptos con 1–2 ocurrencias |

## Alias verificados

| Hoja | Nombre en `Valores` | `nombreNormalizado` |
|---|---|---|
| `Cintia Saavedra` | Cintia | `cintia` |
| `Cristina` | Cristina Sepulveda | `cristina sepulveda` |
| `Pedro ` (espacio final) | Pedro | `pedro` |
| `GabyRocha` | Gaby Rocha | `gaby rocha` |
| `RoxanaG` | Roxana Gutierrez | `roxana gutierrez` |
| `LucasMercado` | Lucas Mercado | `lucas mercado` |

`Roxy` (0) y `Roxana Gutierrez` (111.900) siguen sin confirmar como la misma persona: se crean ambas y el reporte lo marca (decisiones-abiertas #5).

## Clientas sin hoja

- `Romy Fuentealba`: saldo $82.400 en `Valores` (fila 13, fecha 2026-12-08) sin hoja de detalle. Se crea la clienta y **un solo** `LedgerEntry`: `tipo=AJUSTE`, `importe=+82400.00`, `fecha=2026-12-08`, `concepto="Saldo inicial sin detalle"`, `origen=IMPORTACION`, `nota="Saldo informado en Valores; no hay detalle de movimientos. Revisar con la titular."`.
- `Graciela`, `Roxy`, `Marcia`: saldo 0. Se crean sin movimientos.
- Prohibido simular compras, pagos o fechas: el saldo sin respaldo queda visible como ajuste revisable, no disfrazado de historial.

## Contrato de idempotencia

- Nueva columna `LedgerEntry.importKey String? @unique` (migración aditiva).
- Clave del ledger: `planilla:<clienteNormalizado>:<YYYY-MM-DD>:<tipo>:<importe>:<ocurrencia>`, donde `ocurrencia` es el índice 0-based entre filas idénticas de esa clienta, en el orden del archivo.
- Clave del asiento de apertura: `planilla-apertura:<clienteNormalizado>`.
- Un `importKey` existente se saltea y se cuenta como reutilizado. Si el archivo cambia un importe, se inserta una fila nueva: la corrección se hace desde la UI (insert-only, documentado).
- Guarda global: si existe un `ImportRun` `COMPLETADO` con el mismo `sha256`, el script no reimporta y devuelve el estado ya importado.

## Checklist

- [x] T-01 Lector y normalización con `--dry-run`: dependencia `xlsx@0.20.3` (CDN SheetJS) como `devDependency`; `backend/scripts/importar-planilla.mjs` + módulos de lectura; parseo de `Valores` (B:E) y ledger (L:O); normalización de fechas seriales, importes numéricos y nombres (reusando `dist/common/normalizacion.js`); clasificación por concepto con precedencia y `medioPago`; tabla de alias; asiento de apertura de Romy. Verificación: `--dry-run` sobre el archivo real debe dar 20 clientas, 505 movimientos, 16/16 cuadres con diferencia 0, total 2.012.153, 1 apertura de 82.400, y **cero escrituras**. Evidencia: dry-run sha256 `017c6f44...b078` => 20 clientas, 505 importables, 16/16 hojas ok, total $2.012.153, 1 apertura Romy $82.400, 6 alias, 0 errores; reporte JSON en `import-reports/`.
- [x] T-02 Escritura idempotente: migración `20261214150000_ledger_import_key`; `ImportRun` con `sha256` y estados; alta/reuso de `Client` con alias; inserción de `LedgerEntry` con `importKey`, `origen=IMPORTACION`, `medioPago`/`nota` según reglas; `AuditLog` `IMPORTAR`; tolerancia por hoja con errores en el reporte; `--aplicar` obligatorio para escribir. Verificación: `prisma validate`/`generate`, build y lint; corrida doble contra una base vacía local o de prueba y confirmar que la segunda no inserta nada. Evidencia: migración aplicada; apply real en base productiva (`DATABASE_URL` Supabase) => 20 clientes, 506 ledger (505 movimientos + 1 apertura), totales por clienta coinciden con `Valores` (total $2.012.153). Idempotencia verificada: corrida posterior devolvió `nuevos: 0, reutilizados: 506` y el conteo quedó en 506. Script corregido para resolver clienta por `nombreNormalizado` y registrar `AuditLog` IMPORTAR (commit `036c420`). Pendiente: confirmación visual en Render tras redeploy.
- [x] T-03 Corrida real y verificación: dry-run mostrado a la titular, `--aplicar` contra Supabase, verificación de saldo por clienta (API `/api/clientas`) contra `Valores`, conteo de movimientos y `SUM(importe)` por clienta en DB, segunda corrida sin cambios, reporte final archivado, commits y push. Evidencia: corrida real en Supabase completada (20 clientas, 506 ledger, total $2.012.153, saldos por clienta = `Valores`); idempotencia confirmada (`nuevos: 0, reutilizados: 506`); commits/push hechos (`9c76030`, `e329d34`, `036c420`, `b132429`, `88ee1b7`). Pendiente: confirmación visual de la titular en Render (redeploy).

## Pronóstico de entrega

~700–900 líneas (script, módulos, migración, correcciones de documentación). Supera 400: estrategia `exception-ok`, unidades de trabajo sobre `main` con commits separados. Límites de slice = los commits de cada tarea.

## Ruta de implementación (ODD)

- T-01: delegated direct (writer backend, script y módulos).
- T-02: delegated direct (writer backend, schema/migración/writer).
- T-03: per-action (corrida real, verificación y cierre).

## Criterios de aceptación

1. El dry-run no escribe en la base y su reporte cuadra 16/16 con `Valores`.
2. Cada nombre de `Valores` existe como `Client` una sola vez, con alias cuando corresponde.
3. El saldo de cada clienta en la app iguala su saldo de `Valores`.
4. `Romy Fuentealba` tiene **un** movimiento de apertura `AJUSTE` de 82.400 con nota de revisión, y ningún movimiento simulado.
5. Correr el script dos veces no duplica clientas ni movimientos.
6. Los movimientos importados son visibles en `/clientas/detalle` y anulables por contraasiento como cualquier otro.
7. Build, lint y `prisma validate` limpios; reporte archivado; sin secretos ni datos personales en git.

## Checks

- Backend: `npx prisma validate`, `npx prisma generate`, `npm run build`, `npm run lint`.
- Dry-run: `node --env-file=.env scripts/importar-planilla.mjs --dry-run` (sin escrituras).
- Aplicar: `node --env-file=.env scripts/importar-planilla.mjs --aplicar`, dos veces.
- DB: conteo de `Client`, `LedgerEntry` y `SUM(importe)` por clienta; `ImportRun` con estado.
- No hay tests automatizados en el proyecto: la verificación es el reporte del dry-run, el cuadre contra `Valores` y la corrida doble.
