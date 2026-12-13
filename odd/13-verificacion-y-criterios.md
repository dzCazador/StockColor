# 13 — Verificación y criterios de aceptación

## Política

- **Sin tests automatizados generados por el agente**. La regla se hereda de `schoolTracker` y está confirmada para v1 (decisiones-abiertas #13).
- La verificación se hace con build, lint, typecheck, validación de Prisma y checklist manual.
- Cada tarea se marca como completa solo con evidencia observada (salida de comando, captura o resultado manual). Lo no ejecutado queda pendiente, no como hecho.

## Comandos de verificación

| Ámbito | Comando | Criterio |
|---|---|---|
| Backend deps | `cd backend && npm ci --include=dev` | Instala sin errores |
| Backend build | `cd backend && npm run build` | Exit 0 |
| Backend lint | `cd backend && npm run lint` | Sin errores |
| Backend typecheck | `cd backend && npx tsc --noEmit` | Sin errores |
| Prisma validate | `cd backend && npx prisma validate` | Schema válido |
| Prisma generate | `cd backend && npx prisma generate` | Client generado |
| Prisma migration diff (offline) | `cd backend && npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` | SQL generado |
| Frontend deps | `cd frontend && npm ci --include=dev` | Instala sin errores |
| Frontend build | `cd frontend && npm run build` | Exit 0, genera `frontend/out` |
| Frontend typecheck | `cd frontend && npx tsc --noEmit` | Sin errores |
| Health local | levantar backend y pedir `GET /api/health` | Responde 200; `database` puede ser `down` sin DB |
| Env inválido | arrancar backend sin variable obligatoria | Falla nombrando la variable faltante |

## Criterios de aceptación por feature

### Bootstrap / entorno (T-01 a T-07)

- [ ] `odd/` contiene README, 01-13, decisiones-abiertas y tasks/entorno-base.
- [ ] Backend compila (`nest build`/`npm run build`).
- [ ] Frontend compila con `output: "export"`.
- [ ] `prisma validate` y `prisma generate` en exit 0.
- [ ] Migración inicial SQL generada en `backend/prisma/migrations/`.
- [ ] `GET /api/health` responde.
- [ ] `doc/Peluqueras.xls` no aparece en `git status`.

### Auth

- [ ] Login válido devuelve JWT y usuario.
- [ ] Login inválido devuelve 401 genérico.
- [ ] Ruta protegida sin token devuelve 401.
- [ ] `GET /api/auth/me` devuelve la usuaria autenticada.

### Clientas

- [ ] Crear clienta con nombre válido.
- [ ] No permite duplicado por nombre normalizado.
- [ ] Listado muestra saldo, último movimiento y días sin movimiento.
- [ ] Búsqueda por nombre/alias sin distinguir tildes.
- [ ] El detalle de clienta siempre muestra secciones Cuenta corriente y Comprobantes, aunque estén vacías.

### Movimientos

- [ ] Crear compra suma saldo.
- [ ] Crear pago resta saldo.
- [ ] Crear ajuste suma o resta según corresponda.
- [ ] Crear compra suma saldo.
- [ ] Anular movimiento crea contraasiento y no borra el original.
- [ ] No permite segunda anulación del mismo movimiento.

### Importación

- [ ] Dry-run no escribe en base.
- [ ] `--apply` importa ledger y comprobantes.
- [ ] Reejecución no duplica datos.
- [ ] Genera reporte JSON con conteos y alertas.
- [ ] No modifica `doc/Peluqueras.xls`.
- [ ] Clienta sin hoja (Romy Fuentealba) se crea con `LedgerEntry` de apertura `AJUSTE` y sin comprobantes inventados.
- [ ] Diferencia entre saldo de `Valores` y ledger importado genera `AJUSTE` de diferencia marcado para revisión.

### Stock

- [ ] Entrada suma `stockActual`.
- [ ] Salida resta `stockActual`.
- [ ] Ajuste corrige `stockActual`.
- [ ] Salida mayor al stock disponible falla con `STOCK_INSUFICIENTE` y no crea movimiento.
- [ ] Venta con `ReceiptItem.varianteId` descuenta stock.
- [ ] `stockActual` coincide con `SUM(StockMovement.cantidad)`.
- [ ] Reposición calcula `faltante = max(0, stockDeseado - stockActual)`.
- [ ] Variante simple, color y volumen respetan unicidad.

### UI

- [ ] Login y redirección a `/clientas`.
- [ ] Shell responsive.
- [ ] Temas `light|dark|navy|gray|black` persisten y aplican pre-paint.
- [ ] Confirmaciones con `ConfirmDialog`, no `window.confirm`.
- [ ] Errores y éxitos con feedback visible.

## Checklist manual de cuentas

Ejecutar sobre datos de prueba o importados. Registrar resultado observado.

| # | Caso | Resultado esperado |
|---|---|---|
| 1 | Compra 10.000 | Saldo 10.000 |
| 2 | Pago 4.000 sobre 10.000 | Saldo 6.000 |
| 3 | Pago 12.000 sobre 10.000 | Saldo -2.000 (a favor) |
| 4 | Ajuste -1.000 sobre 6.000 | Saldo 5.000 |
| 5 | Ajuste +500 sobre 5.000 | Saldo 5.500 |
| 6 | Anular compra 5.500 | Contraasiento -5.500, saldo 0, ambos visibles |
| 7 | Compra 310.000 (reestructuración) | Saldo +310.000 |
| 8 | Clienta sin movimientos | Saldo 0, "Sin movimientos" |
| 9 | Dos pagos parciales 3.000 y 2.000 sobre 10.000 | Saldo 5.000 |
| 10 | Importe 10.005 | Se guarda/muestra 10.01 |
| 11 | Búsqueda `roxana` | Encuentra RoxanaG (según datos cargados) |
| 12 | Búsqueda `cintia` | Encuentra Cintia Saavedra |
| 13 | Sammy importada | Saldo -1.100 |
| 14 | GabyRocha importada | Saldo incluye la compra de 310.000 |
| 15 | Export CSV de saldos | Archivo descargado con columnas esperadas |
| 16 | Clienta en Valores sin hoja (Romy) | Se crea clienta + movimiento de apertura `AJUSTE` por saldo informado; comprobantes vacíos |
| 17 | Diferencia Valores vs ledger importado | Se crea `AJUSTE` de diferencia marcado para revisión |
| 18 | Clienta con hoja | Ledger y comprobantes importados; secciones visibles |
| 19 | Entrada stock 3 | `stockActual` aumenta 3 |
| 20 | Salida stock mayor al disponible | Error `STOCK_INSUFICIENTE` |
| 21 | Reposición con deseado 5 y actual 2 | Faltante 3 |

## Smoke en producción

- [ ] `GET /api/health` responde 200.
- [ ] Login con usuario `ADMIN`.
- [ ] Listado de clientas carga.
- [ ] Detalle de una clienta muestra movimientos.
- [ ] Alta de un movimiento de prueba y verificación de saldo.
- [ ] Anulación del movimiento de prueba (dejar saldo consistente).
- [ ] Export CSV descarga.
- [ ] Carga inicial desde celular (responsive + login + listado).

## Definición de terminado

Una tarea/feature se considera terminada cuando:

1. El código y/o docs de su alcance están completos.
2. Los comandos de verificación aplicables pasaron con evidencia.
3. El checklist manual aplicable fue ejecutado o quedó marcado como pendiente explícito.
4. No hay secretos ni datos reales versionados.
5. El cambio está trazado en el documento de tareas correspondiente (`tasks/entorno-base.md` o el que aplique).
