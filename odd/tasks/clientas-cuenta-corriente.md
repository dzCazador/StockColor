# Feature: clientas-cuenta-corriente

## Objective

Implementar el núcleo de cuentas corrientes: alta y administración de clientas, registro de movimientos (compra, pago, ajuste), cálculo de saldo y anulación por contra-asiento, con listado y detalle en la UI.

## Problem

Hoy los saldos viven en `doc/Peluqueras.xls`. El sistema ya tiene auth, esquema y shell, pero ninguna pantalla ni endpoint de negocio: no se puede dar de alta una clienta, registrar un movimiento ni consultar un saldo.

## Why

Es la razón de ser del sistema y el prerequisito de la importación: sin clientas y ledger no hay dónde cargar la planilla ni qué mostrar.

## Scope

- Backend `clientas`: CRUD, listado con saldo y días sin movimiento, detalle con historial.
- Backend `movimientos`: alta con regla de signo, listado, anulación por contra-asiento auditada.
- Cambio de esquema: `LedgerEntry.anulacionDeId` único + relación de anulación.
- Frontend: `/clientas` (listado, búsqueda, alta), `/clientas/detalle?id=` (saldo, historial, alta de movimiento, anulación), `/movimientos/nuevo?clienteId=`.
- Servicios de API y formateo de moneda/fecha es-AR.
- Auditoría de altas y anulaciones.

## Out of scope

- Importación del Excel (feature siguiente).
- Comprobantes de compra y sus ítems.
- Stock y reposición.
- Edición de movimientos existentes (solo alta y anulación).
- Gestión de usuarios.

## Constraints

- Rol único ADMIN.
- Importes `Decimal(12,2)`; el request envía importe absoluto y el tipo define el signo; `AJUSTE` exige `direccion` (`SUMA|RESTA`).
- `COMPRA` suman; `PAGO` resta; `AJUSTE` según dirección.
- Saldo = suma de importes de todos los movimientos; negativo = saldo a favor.
- No se borran movimientos: la anulación crea un contra-asiento `AJUSTE` con importe opuesto y `anulacionDeId`; un movimiento no se anula dos veces.
- Toda clienta expone `movimientos` (puede ser vacío) y su saldo.
- Envelope `{success:true,data,meta?}`; errores `{code,message}`.
- Sin tests automatizados; verificación por build, lint, tsc y smoke con curl contra Supabase.

## Notas de implementación

- `saldo = SUM(LedgerEntry.importe)`; se expone como string decimal para no perder precisión.
- `ultimoMovimientoAt` usa `MAX(fecha)` contable; `diasSinMovimiento` = días calendario desde esa fecha. Sin movimientos: ambos `null` y la UI muestra "Sin movimientos".
- Listado: `q` busca por `nombreNormalizado` y `alias` (insensitive); `conSaldo=true` filtra saldo != 0; `limit` 20 default/100 máximo; `offset` 0.
- `POST /api/clientas` normaliza con `normalizarTexto`; duplicado => `409 DUPLICATE_CLIENT`.
- `PATCH /api/clientas/:id` recalcula `nombreNormalizado` si cambia el nombre y valida duplicado.
- `POST /api/clientas/:id/movimientos`: importe absoluto > 0; `COMPRA` suman, `PAGO` resta, `AJUSTE` usa `direccion` (`SUMA`/`RESTA`); `PAGO` exige `medioPago`; `AJUSTE` exige `nota`.
- Anulación: crea `AJUSTE` con `importe = -original.importe`, `anulacionDeId = original.id`, nota obligatoria; `AuditLog` con `accion = ELIMINAR`, `entidad = LedgerEntry`, `detalle = { accion: 'ANULACION', contraasientoId }`.
- Regla de anulación: inmutable si el original ya tiene contraasiento (`409 MOVEMENT_ALREADY_VOIDED`) o si el original es en sí un contraasiento (`422 INVALID_MOVEMENT_STATE`).
- Envelope manual por controller, igual que `auth.controller.ts` (`{ success: true, data }`, `meta` en listados).

## Route declaration

- T-01: delegated direct (writer backend).
- T-02: delegated direct (mismo writer backend, secuencial).
- T-03: delegated direct (writer frontend).
- T-04: per-action worker (smoke y builds) + inline (cierre).

## Delivery forecast

~1.200–1.800 líneas (backend + UI + migración). Supera 400: se entrega en 3 unidades de trabajo (backend, frontend, verificación) sobre `main`, con commits separados.

## Acceptance criteria

1. `GET /api/clientas` devuelve items con `saldo`, `ultimoMovimientoAt` y `diasSinMovimiento`, con búsqueda y paginación.
2. `POST /api/clientas` normaliza el nombre y rechaza duplicados con `DUPLICATE_CLIENT`.
3. `POST /api/clientas/:id/movimientos` aplica el signo correcto y rechaza importes <= 0 con `INVALID_AMOUNT`.
4. `POST /api/movimientos/:id/anular` crea el contra-asiento y rechaza una segunda anulación con `MOVEMENT_ALREADY_VOIDED`.
5. El detalle devuelve movimientos ordenados por fecha descendente y saldo consistente.
6. La UI permite listar, buscar, crear clienta, ver detalle, cargar movimientos y anular con confirmación.
7. Builds y lint limpios; smoke con datos reales y limpieza posterior.
8. Commits por unidad, sin atribución de IA.

Los códigos de error son los de `odd/09-api.md` (`DUPLICATE_CLIENT`, `MOVEMENT_ALREADY_VOIDED`, `INVALID_AMOUNT`, `INVALID_MOVEMENT_STATE`, `VALIDATION_ERROR`, `NOT_FOUND`, `FORBIDDEN`). No se inventan códigos en español.

## Checklist

- [x] T-01 Backend clientas: módulo, DTOs, service, controller, listado con agregados, CRUD y auditoría. Ruta: delegated direct.
- [x] T-02 Backend movimientos: alta con regla de signo, anulación con contra-asiento, campo `anulacionDeId` y migración aplicada. Ruta: delegated direct + migración per-action. Evidencia: schema enum reduced, `anulacionDeId` + self-relation, migration `20261212130000_anulacion_movimientos` applied to Supabase, build/lint PASS, smoke 19/19 PASS (signos, saldos, 422 INVALID_AMOUNT, 400 VALIDATION_ERROR, 409 MOVEMENT_ALREADY_VOIDED, 422 INVALID_MOVEMENT_STATE, cleanup OK). Decision resolved: restructure = `COMPRA` (sin tipo propio).
- [x] T-03 Frontend: `/clientas`, `/clientas/detalle`, `/movimientos/nuevo`, `services/api.ts` (`apiFetchEnvelope`), `services/clientas.ts`, `services/format.ts`. Ruta: delegated direct + corrección inline. Evidencia: build OK (16 rutas estáticas), lint OK, IDs de clientas y movimientos tratados como UUID `string` (el writer los había tipado como `number`; corregido).
- [ ] T-04 Verificación: builds/lint/tsc, smoke local con Supabase, limpieza de datos de prueba, commits y push. Ruta: per-action + inline.

## Progress

Creada el 2026-12-12.

- T-01 completada y commiteada (`feat(clientas): add listing and CRUD with ledger balance`). Endpoints: `GET /api/clientas`, `POST /api/clientas`, `GET /api/clientas/:id`, `PATCH /api/clientas/:id`, con saldo agregado, `ultimoMovimientoAt`, `diasSinMovimiento`, auditoría CREAR/MODIFICAR y códigos de error de `09`.
- T-02 completada (`feat(movimientos): add ledger movements with void by counter-entry`). Endpoint: `POST /api/clientas/:id/movimientos` con regla de signo, `anulacionDeId` único, contraasiento `AJUSTE`, y códigos de error de `09`.
- T-03 completada. Servicios `apiFetchEnvelope`/`clientas.ts`/`format.ts` y las tres pantallas (listado con búsqueda/paginación/alta, detalle con cuenta corriente y anulación auditada, formulario de movimiento con validaciones condicionales). Build y lint del frontend PASS. Los IDs se manejan como UUID `string`, no `number`. T-04 next.

## Verification evidence

- `npx prisma generate` (backend): PASS
- `npm run build` (backend): PASS
- `npm run lint` (backend): PASS
- Readback estructural del controller/service y spot check del build por el orquestador: PASS
- RDD suspendido: `gentle-ai review assess` devuelve `unassessable` porque OpenCode no es runtime elegible para revisión inmutable (solo claude-code/codex). Riesgo tratado como alto; verificación independiente prevista en T-04.

## Open risks

- La agregación de saldo con `groupBy` y paginación puede necesitar ajuste si el volumen crece; v1 con decenas de clientas.
- Enum `LedgerEntryType` reducido a `COMPRA`, `PAGO`, `AJUSTE`; migración aplicada y esquema consistente en todos los documentos. Caso GabyRocha 310.000 registrado como `COMPRA` con concepto "reestructuración".
- La anulación requiere migración nueva sobre la base ya migrada; se escribe el SQL a mano y se aplica con `prisma migrate deploy` (el pooler no permite shadow database).
- El saldo se devuelve como string decimal para no perder precisión.

## Next step

T-01: backend de clientas.
