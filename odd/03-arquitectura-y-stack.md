# 03 — Arquitectura y stack

## Resumen de decisiones

| Área | Decisión | Alternativa descartada y motivo |
|---|---|---|
| Frontend | Next.js 16.3.5 (App Router), React 19.2.8, TypeScript 6, Tailwind 4 CSS-first, radix-ui, class-variance-authority, clsx, lucide-react, sonner | Vite/SPA: se mantiene paridad con el estándar heredado; el export estático de Next resuelve el hosting simple |
| Backend | NestJS 12 (ESM), TypeScript 6, Prisma 5.22, Joi, @nestjs/swagger, @nestjs/jwt, argon2, oxlint | Express suelto: se pierde la estructura modular y validación ya estandarizada |
| Base de datos | PostgreSQL en Supabase (plan gratuito) | SQLite: Render Free usa filesystem efímero y no ofrece disco persistente en el plan gratuito |
| Archivos | Sin storage en v1. Fotos de comprobantes quedan para fase posterior | Guardar binarios en base o en disco: no hace falta en v1 y complica el deploy |
| Autenticación | JWT propio emitido por Nest, contraseñas con argon2id | Supabase Auth: dejaría dos fuentes de verdad para permisos |
| Frontend deploy | Export estático de Next (`output: 'export'`, carpeta `frontend/out`) servido por el mismo backend Nest | Vercel separado: suma un despliegue/origen y CORS; no hace falta para uso de mostrador |
| Hosting | Render Web Service Free (Node), región Oregon: sirve API + frontend estático | Vercel: descartado para esta etapa. Render Postgres Free: descartado (se usa Supabase) |
| Búsqueda | SQL `LIKE`/`contains` sobre nombre normalizado + filtro por estado/saldo | Motor de búsqueda externo: volumen chico (decenas de clientas) no lo justifica |
| Moneda y cálculo | ARS, `Decimal(12,2)`, saldo calculado con `SUM(importe)`, redondeo half-up a 2 decimales | Saldo persistido/corrido: riesgo de desincronización; el ledger es la fuente de verdad |

### Por qué no SQLite

SQLite es un archivo en disco. Render Free usa filesystem efímero (se pierde en cada deploy/reinicio) y no ofrece disco persistente en el plan gratuito. Como la base ya vive en Supabase, usar su Postgres gratuito simplifica el despliegue. El schema de Prisma se mantiene portable: si más adelante se quiere otro proveedor de Postgres, el cambio es de conexión, no de modelo.

## Stack

### Backend

| Componente | Versión / elección |
|---|---|
| Runtime | Node.js (ESM, `"type": "module"`) |
| Framework | NestJS 12 |
| Lenguaje | TypeScript 6 (`nodenext`) |
| ORM | Prisma 5.22 |
| Base de datos | PostgreSQL (Supabase) |
| Validación de entrada | class-validator + class-transformer |
| Validación de entorno | Joi |
| Auth | `@nestjs/jwt` + argon2id |
| Documentación API | `@nestjs/swagger` en `/api` |
| Lint | oxlint |

### Frontend

| Componente | Versión / elección |
|---|---|
| Framework | Next.js 16.3.5 (App Router) |
| UI runtime | React 19.2.8 |
| Lenguaje | TypeScript 6 |
| Estilos | Tailwind v4 CSS-first (sin `tailwind.config`) |
| Componentes | radix-ui |
| Variantes | class-variance-authority |
| Utilidades de clases | clsx |
| Íconos | lucide-react |
| Notificaciones | sonner |
| Build | `output: "export"` (estático en `frontend/out`) |

### Base de datos

- PostgreSQL administrado por Supabase (plan Free).
- Prisma como ORM y gestor de migraciones.
- Conexión de la app por pooler (`DATABASE_URL`, puerto 6543).
- Conexión directa para migraciones (`DIRECT_URL`, puerto 5432), usada desde una máquina de desarrollo.

## Límites gratuitos que condicionan el diseño

| Servicio | Límite relevante | Consecuencia en el diseño |
|---|---|---|
| Supabase Free | 500 MB de base; proyectos pausados tras ~7 días sin actividad; sin backups automáticos | El volumen es chico (decenas de clientas, miles de movimientos como máximo). Se necesita respaldo manual y reactivación si se pausa |
| Supabase Free | Egress mensual limitado | Evitar payloads grandes; paginación en listados |
| Render Free (web service) | Se duerme tras 15 min sin tráfico entrante; arranque en frío ~1 min; 512 MB RAM; filesystem efímero; 750 h/mes | Aceptable para uso de mostrador. No guardar estado local. Cold start es la principal limitación |
| Render Free | Sin pre-deploy command | Las migraciones se ejecutan manualmente desde la máquina de desarrollo |

Las cifras corresponden a la documentación pública consultada al armar esta spec. Verificarlas antes de desplegar.

## Diagrama

```
  Navegador (ADMIN / consulta futura)
    │  HTML/JS + JSON + Bearer JWT (mismo origen)
    ▼
  Render (servicio Node único, Free, Oregon)
    ├─ sirve frontend estático (export de Next, frontend/out)
    └─ API NestJS (/api)
         │ Prisma (pooler)
         ▼
  PostgreSQL (Supabase)
```

Sin storage de archivos en v1. Sin servicios adicionales.

## Estructura del repositorio

```
StockColor/
  odd/                        ← esta especificación
  backend/                    ← NestJS + Prisma (módulos por dominio)
    prisma/
      schema.prisma
      migrations/
    scripts/
      create-admin.mjs
      importar-planilla.mjs
    src/
      main.ts
      app.module.ts
      config/
      common/
      modules/
        auth/
        health/
        clients/
        ledger/
        receipts/
        imports/
        audit/
  frontend/                   ← Next.js App Router (export estático)
    out/                      ← build estático servido por backend
    src/
      app/
      components/
      services/
      lib/
  doc/                        ← datos fuente locales (ignorado por git)
  import-reports/             ← reportes de importación (ignorado por git)
  package.json                ← scripts raíz (dev con concurrently)
  .gitignore
```

`doc/` contiene datos personales/reales y no se versiona. `import-reports/` puede contener datos derivados de la planilla y tampoco se versiona.

## Reglas de arquitectura

- **Backend por dominio**: `auth/`, `health/`, `clients/`, `ledger/`, `receipts/`, `imports/`, `audit/`. Cada módulo con `dto/`, controller, service y module cuando aplique.
- **DTOs con class-validator**; cadenas recortadas con `@Transform`.
- **Respuesta estándar**: éxito `{ success: true, data, meta? }`; error `{ code, message }`; `meta = { total, limit, offset }` en listados.
- **Errores**: `ConflictException` para duplicados, `NotFoundException` para recursos inexistentes, `BadRequestException`/`UnprocessableEntityException` para validación de negocio.
- **Configuración**: `.env` validado con Joi al arranque (`src/config/env.validation.ts`), `allowUnknown: true`. Cada variable nueva se agrega en: esquema Joi, lectura tipada y `.env.example`.
- **Swagger** en `/api` con `@ApiTags` y `@ApiOperation` en español. Desactivable por `SWAGGER_HABILITADO`.
- **Guard JWT global** con `@Public()` solo en login y health. Autorización por rol con `@Roles()`.
- **Auditoría**: toda alta, cambio, anulación, login e importación se registra en `AuditLog`. Las operaciones que modifican datos y auditoría se hacen en la misma transacción cuando corresponda.
- **Frontend**: un solo helper `apiFetch` que no dispara requests sin token; servicios en `src/services/<modulo>/`.
- **Imports backend**: ESM con extensión `.js` en imports relativos, `moduleResolution: nodenext`.
- **Moneda**: importes `Decimal(12,2)`, redondeo half-up a 2 decimales, moneda ARS fija.

## Versiones

| Componente | Versión de referencia |
|---|---|
| Node.js | 22 LTS (compatible con Render) |
| NestJS | 12 |
| Prisma | 5.22 |
| Next.js | 16.3.5 |
| React | 19.2.8 |
| TypeScript | 6 |
| Tailwind CSS | 4 |
| oxlint | última estable al momento del scaffold |

Las versiones mayores siguen el estándar de `schoolTracker`. Prisma se mantiene en 5.22 por paridad; la migración a Prisma 7 es un tema aparte.

