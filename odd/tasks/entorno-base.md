# Feature: entorno-base

## Objective

Crear la base documental y de código de StockColor — sistema de cuentas corrientes de clientas de peluquería y control de stock de productos — replicando el estándar de ingeniería de `schoolTracker`: monorepo `backend/` (NestJS + Prisma + Postgres) + `frontend/` (Next.js static export + Tailwind v4), documentación ODD completa y despliegue documentado en Render + Supabase.

## Problem

Hoy las cuentas corrientes se llevan en `doc/Peluqueras.xls` (BIFF8): 16 hojas de clientas con comprobantes y libro mayor en paralelo, más una hoja `Valores` con el resumen de deuda. Los saldos del ledger son confiables, pero los comprobantes no cuadran contra el ledger en 10 de 16 hojas (desvío total $827.105), hay clientas duplicadas (`Roxy` / `Roxana Gutierrez`), una deuda sin hoja de detalle (Romy Fuentealba, $75.200) y bloques de comprobantes viejos/duplicados. La planilla no permite consultar saldos por clienta sin abrir el archivo, no deja historial de quién cambió qué y no escala.

## Why

Se necesita una fuente de verdad consultable, auditable y accesible desde cualquier dispositivo, con el mismo ledger como autoridad contable y los comprobantes como respaldo. Primero se crea el entorno (documentación + esqueleto funcional) para que la implementación posterior avance sobre decisiones cerradas.

## Scope

- `odd/` completo: README, documentos 01–13 (incluye `06-stock-productos.md`), `decisiones-abiertas.md` y este archivo de tareas.
- Raíz del repo: `package.json` con scripts `dev`, `.gitignore` (datos personales de `doc/` nunca versionados).
- `backend/`: scaffold NestJS 12 ESM con validación Joi de entorno, Swagger en `/api`, Prisma 5.22 con esquema del dominio (cuentas corrientes + stock), módulo `health`, auth JWT propia (login + `/me`), guards/decoradores comunes, `SpaFallbackFilter`, `oxlint`, `.env.example` y script de alta de admin.
- `frontend/`: scaffold Next.js 16 static export, Tailwind v4 CSS-first con los cinco temas de apariencia de schoolTracker, cliente API con envelope, sesión en `sessionStorage`, shell autenticado, login y páginas placeholder (incluye `/stock`).
- Modelo de stock: producto genérico con cantidad; variantes por color para tinturas Framesi Glamour y por volumen para oxidantes (5, 10, 20, 30 y 40 vol).
- Migración inicial de Prisma generada offline (`migrate diff`).

## Out of scope

- Lógica de negocio: ABM de clientas, movimientos, comprobantes, cálculo de saldos, importación del Excel, movimientos de stock, reportes. Queda en tareas posteriores.
- Carga inicial del catálogo Framesi Glamour: depende de la lista de colores que aporte la usuaria (T-08).
- Tests automatizados (regla heredada: verificación por build/lint/tsc y checklist manual).
- Storage de archivos (comprobantes fotografiados) y envío de recordatorios.
- Despliegue efectivo en Render/Supabase (solo se documenta el procedimiento).

## Constraints

- Stack y versiones de schoolTracker: Nest 12, Prisma 5.22, Next 16.3.5, React 19.2.8, Tailwind 4, TypeScript 6, oxlint, sin Prettier, sin tests generados.
- Backend ESM (`"type": "module"`, imports con `.js`, `nodenext`).
- Idioma: docs y UI en español rioplatense; identificadores, commits y variables de entorno en inglés; columnas de base en español.
- Envelope API: éxito `{ success: true, data, meta? }`; error `{ code, message }`; `meta = { total, limit, offset }`.
- Moneda ARS, importes `Decimal(12,2)`, saldo con signo (negativo = saldo a favor).
- Toda clienta tiene cuenta corriente y planilla de compras, aunque estén vacías. No existe clienta "sin pestaña": la importación crea la clienta desde `Valores` y registra el saldo informado como movimiento de apertura auditado (`AJUSTE` con motivo `SALDO_INICIAL`, nota "sin detalle en la planilla"). Nunca se deja una deuda fuera del ledger ni se inventan compras.
- Rol único `ADMIN` (titular del sistema) en v1, con acceso total. `CONSULTA` queda previsto para futuro. No existe rol de operadora ni una segunda cuenta.
- Sin credenciales reales en el repo.
- Stock: cada producto o variante tiene `stockActual` y `stockDeseado` (cantidad objetivo para reposición). El faltante de pedido se calcula `max(0, stockDeseado - stockActual)`. Cantidad `Decimal(12,2)`; un producto sin variantes usa una variante única. Tinturas: una variante por color. Oxidantes: una variante por volumen. Las ventas por comprobante descuentan stock; las entradas y ajustes son movimientos auditados. Nunca stock negativo silencioso: se bloquea o se avisa.
- Heurística de 400 líneas por tarea: solo orientativa. El bootstrap completo excede ese número por diseño.

## Route declaration

- T-01: delegated direct (un writer para los 13 documentos; rutas resueltas por el orquestador).
- T-02: inline (dos archivos mecánicos ya decididos).
- T-03: delegated direct (writer único backend).
- T-04: per-action worker (comando Prisma).
- T-05: delegated direct (writer único frontend).
- T-06: per-action worker (instalaciones y builds).
- T-07: inline (verificación del orquestador).

## Delivery forecast

Bootstrap: ~1.500–2.500 líneas de documentación y ~2.000 líneas de scaffold. Supera el presupuesto de 400 líneas, pero es el seed de un repo vacío sin base contra la cual abrir un PR. Estrategia: `exception-ok` para este bootstrap; los commits se separan por unidad de trabajo (docs / backend / frontend / verificación) y las features posteriores usan `ask-on-risk`.

## Acceptance criteria

1. `odd/` contiene README, 01–13, decisiones y tasks, con el formato y las secciones del estándar.
2. `npm --prefix backend run build` y `npm --prefix frontend run build` terminan exit 0.
3. `npx tsc --noEmit` limpio en backend y frontend; `npm --prefix backend run lint` limpio.
4. `GET /api/health` responde 200 con `database: down` sin base (arranque sin `DATABASE_URL` falla nombrándola).
5. `prisma validate` y `prisma generate` exit 0 sin base de datos.
6. Migración inicial SQL generada offline en `backend/prisma/migrations/`.
7. Frontend compila con `output: "export"` y conserva los temas `light|dark|navy|gray|black`.
8. El esquema Prisma incluye `Product`, `ProductVariant` y `StockMovement` con soporte de color, volumen, `stockActual` y `stockDeseado`.
9. `git status` limpio; un commit por unidad de trabajo, conventional commits en inglés, sin atribución de IA.

## Checklist

- [x] T-01 Documentación ODD: 15 archivos en `odd/` (README, 01–13 y decisiones) con estructura del estándar, datos reales de la planilla y decisiones de producto, incluido stock. Ruta: delegated direct. Evidencia: 15 `.md` presentes, títulos 01–13 correctos, sin referencias cruzadas viejas, sin nombres prohibidos.
- [x] T-02 Raíz: `package.json` con `concurrently` y `.gitignore` con `doc/` ignorado. Ruta: inline. Evidencia: `git check-ignore` exit 0 para `doc/Peluqueras.xls`, `backend/.env` y `node_modules`.
- [x] T-03 Backend scaffold: Nest 12 ESM, Joi, Swagger, Prisma schema (cuentas + stock), health, auth, common, oxlint, `.env.example`. Ruta: delegated direct. Evidencia: `nest build`, `oxlint` y `tsc --noEmit` exit 0; 292 paquetes instalados; rutas `/api/auth/login`, `/api/auth/me`, `/api/health` mapeadas.
- [x] T-04 Migración inicial: `prisma migrate diff --from-empty --script` + `prisma generate`. Ruta: per-action worker. Evidencia: `20261212000000_init/migration.sql` (8.723 bytes) con `NULLS NOT DISTINCT` para variantes; `prisma validate` exit 0; cliente generado.
- [x] T-05 Frontend scaffold: Next 16 export, Tailwind v4 con 5 temas, cliente API, sesión, shell, login y placeholders (incluye `/stock` y `/reposicion`). Ruta: delegated direct. Evidencia: `next build` exit 0 (15 rutas estáticas), `eslint` exit 0, `frontend/out` generado.
- [x] T-06 Verificación: instalaciones, builds, lint, tsc, arranque backend con health. Ruta: per-action worker. Evidencia: backend build/lint/tsc exit 0; frontend build/lint exit 0; `GET /api/health` local 200 `{"status":"degraded","database":"down"}` sin base; health remoto 200 en Render.
- [x] T-07 Cierre: revisión del orquestador, commits por unidad, Estado de `git status`. Evidencia: commits `2c24088`, `abbfc5d` y anteriores; push a `origin/main`; `git status` limpio.
- [x] T-08 Catálogo Framesi Glamour y oxidantes: seed con colores y volúmenes provistos por la usuaria. Ruta: per-action (ya ejecutado como T-05 de stock-productos). Evidencia: `backend/scripts/seed-catalogo.mjs` (`npm run catalogo:seed`, commit `cc49500`); en Supabase: `FRAMCOLOR GLAMOUR` (92 tonos, $9.400) + `Oxidante Framesi` (5/10/20/30/40 vol, $16.000) + `DECOLOR B` ($47.000). Idempotente (segunda corrida 0 creados). Nota: el doc declara 86 tonos pero enumera 92; se sembraron los 92 de `odd/06` (decisión registrada en `stock-productos.md`).
- [x] T-09 Reposición: listado de faltantes por variante (`stockDeseado - stockActual`), agrupado por marca/proveedor, con export CSV para armar el pedido. Ruta: delegated direct (implementado en stock-productos T-03/T-04/T-07). Evidencia: `GET /api/reposicion` y `GET /api/reposicion/export` (`ReposicionController`), `/reposicion` en frontend con agrupado por marca, cantidad a pedir editable, copiar/CSV/imprimir; commits `fa96cf8`, `f4951b5`, `e8f819f`, `c4a5595`.
- [x] T-10 Base de datos: conectar Supabase con Session pooler (IPv4), `prisma migrate deploy` y crear la cuenta ADMIN. Ruta: per-action worker. Evidencia: pooler `aws-1-us-west-2`; migración `20261212000000_init` aplicada; usuario `admin` (ADMIN) creado; health local `{"status":"ok","database":"ok"}`; login OK (token 289 chars).
- [x] T-11 Despliegue Render: servicio `https://stockcolor.onrender.com` con `/api/health` 200; falta configurar `DATABASE_URL` (pooler) y `CORS_ORIGINS` en el dashboard para que la base quede `ok` en producción. Ruta: dashboard. Evidencia: health remoto 200 `{"status":"ok","database":"ok"}` (verificado 2026-12-14). Servicio único (mismo origen), CORS no bloquea.

## Progress

Bootstrap iniciado el 2026-12-12 sobre repo vacío `dzCazador/StockColor` (remote `origin` configurado, sin commits). Excepción documentada: el primer commit se hace sobre `main` porque es el seed del proyecto y no existe base contra la cual abrir un PR.

Ampliación de alcance 2026-12-12: la usuaria agrega control de stock. Productos generales por cantidad; tinturas Framesi Glamour por color; oxidantes por volumen (5/10/20/30/40 vol). Queda pendiente la lista de colores para T-08.

Segunda ampliación 2026-12-12: cada producto o variante lleva `stockDeseado` (objetivo de reposición) además de `stockActual`; el faltante `max(0, stockDeseado - stockActual)` alimenta el listado de pedidos (T-09).

Corrección 2026-12-12: una sola cuenta `ADMIN` (titular) en v1; `CONSULTA` solo futuro. No se admiten cuentas ni roles operativos adicionales.

Corrección 2026-12-12: toda clienta tiene cuenta corriente y planilla de compras en el sistema. La importación no replica la ausencia de pestaña: crea la clienta y registra el saldo de `Valores` como movimiento de apertura auditado, sin inventar compras.

Cierre del bootstrap 2026-12-12: docs, backend, frontend, base y admin verificados; Render `https://stockcolor.onrender.com` responde health 200. Pendiente: variables de producción en Render (pooler + CORS), catálogo y lógica de negocio (T-08/T-09).

## Verification evidence

- Docs: 15 archivos `odd/*.md` (01–13, README, decisiones) + este task; títulos y orden verificados; `grep` de nombres prohibidos = 0.
- Backend: `npm install` 292 paquetes; `nest build` exit 0; `oxlint src/` exit 0; `tsc --noEmit` exit 0; `prisma validate` exit 0 con env de prueba; `prisma generate` exit 0; `GET /api/health` local 200 `{"status":"degraded","database":"down"}`.
- Frontend: `npm install` 434 paquetes; `next build` exit 0 (15 rutas estáticas); `eslint` exit 0; `frontend/out/*.html` presente.
- Repo: `git status` limpio; 4 commits de bootstrap; `origin/main` = `2c24088`; Render `https://stockcolor.onrender.com/api/health` 200 `{"status":"degraded","database":"down"}`.
- Pendiente de evidencia real: configurar Supabase y CORS en Render y smoke productivo.

Conexión a base (2026-12-12): Session pooler `aws-1-us-west-2.pooler.supabase.com:5432`; `prisma migrate deploy` aplicó la migración inicial; `npm run admin:crear` creó `admin` (ADMIN); health local `{"status":"ok","database":"ok"}` y login exitoso.

## Open risks

- El esquema Prisma puede requerir ajustes al implementar la importación (bloques sin fecha, ajustes negativos, comprobantes duplicados).
- Sin base de datos conectada todavía: el host directo de Supabase resuelve solo IPv6 (P1001); se necesita el connection string del Session pooler IPv4 para migrar.
- El catálogo Framesi y los volúmenes reales de oxidante pueden no coincidir con la oferta pública del fabricante; se cargan con lo que confirme la usuaria.
- La planilla sigue siendo la fuente de verdad hasta que exista importación verificada; no se borra ni se modifica.

## Next step

T-01: redactar la documentación ODD con los datos relevados, incluida la sección de stock; luego T-02..T-07 del scaffold. T-08 espera la lista de colores.
