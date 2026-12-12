# StockColor

Sistema de **cuentas corrientes de clientas de peluquería** y **control de stock de productos**.

Reemplaza la planilla `doc/Peluqueras.xls`: cada clienta tiene su cuenta corriente (ledger) y su planilla de compras, aunque estén vacías. El ledger es la fuente de verdad; los comprobantes son respaldo. El stock se lleva por producto y por variante: color para las tinturas Framesi Glamour y volumen para los oxidantes (5, 10, 20, 30 y 40 vol), con stock actual y stock deseado para armar pedidos.

## Estado

Bootstrap completado: documentación ODD, backend NestJS con auth y esquema del dominio, frontend Next.js con temas y shell autenticado, migración inicial y despliegue en Render.

Pendiente: lógica de negocio (clientas, movimientos, comprobantes, importación del Excel, stock y reposición), conexión efectiva a Supabase y carga del catálogo. Ver `odd/13-verificacion-y-criterios.md` y `odd/tasks/entorno-base.md`.

## Stack

| Capa | Tecnología |
|---|---|
| Backend | NestJS 12 (ESM) + Prisma 5.22 + PostgreSQL (Supabase) |
| Frontend | Next.js 16 (static export) + React 19 + Tailwind CSS 4 |
| Auth | JWT propio (argon2, issuer/audience `stock-color`) |
| Deploy | Un servicio Render Free (API + estáticos) + Supabase Postgres |
| Lint | oxlint (backend) + ESLint (frontend). Sin tests automatizados por decisión de proyecto |

## Estructura

```
backend/            API NestJS + Prisma (schema, migraciones, scripts)
frontend/           Next.js App Router con output: "export"
odd/                Documentación ODD (contexto, modelo, API, UI, despliegue)
doc/                Datos de origen (no versionado: contiene datos personales)
```

## Requisitos

- Node.js 24.15+ (o 22.22+)
- npm 11+
- PostgreSQL 15+ (Supabase)

## Puesta en marcha

```bash
# 1. Dependencias
npm install
npm --prefix backend install
npm --prefix frontend install

# 2. Configuración
copy backend\.env.example backend\.env   # completar DATABASE_URL, DIRECT_URL, JWT_SECRET, CORS_ORIGINS

# 3. Base de datos (desde la máquina de desarrollo)
cd backend
npx prisma migrate deploy
npm run admin:crear                       # requiere ADMIN_USUARIO y ADMIN_CLAVE en .env

# 4. Desarrollo
cd ..
npm run dev                               # backend :4000 + frontend :3000
```

El frontend se compila con `output: "export"`; en producción el backend sirve `frontend/out` y resuelve las rutas con `SpaFallbackFilter`.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Backend y frontend juntos |
| `npm run dev:back` | Solo backend (`:4000`) |
| `npm run dev:front` | Solo frontend (`:3000`) |
| `npm --prefix backend run build` | Compila Nest a `backend/dist` |
| `npm --prefix backend run lint` | oxlint sobre `backend/src` |
| `npm --prefix backend run admin:crear` | Crea/actualiza la cuenta ADMIN |
| `npm --prefix frontend run build` | Export estático a `frontend/out` |

## API

Base: `/api`. Envelope de éxito `{ success: true, data, meta? }`; error `{ code, message }`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Estado del servicio y de la base |
| POST | `/api/auth/login` | Login (throttle 5/min) |
| GET | `/api/auth/me` | Usuario autenticado |

El contrato completo (clientas, movimientos, comprobantes, stock, reposición, auditoría) está en `odd/09-api.md`.

## Despliegue (Render)

- **Root Directory**: vacío (raíz del repo)
- **Build Command**:
  ```bash
  npm --prefix frontend ci --include=dev && NODE_ENV=production npm --prefix frontend run build && cd backend && npm ci --include=dev && npx prisma generate && npm run build
  ```
- **Start Command**: `npm --prefix backend run start:prod`
- **Health Check Path**: `/api/health`
- **Variables**: `NODE_VERSION=24.15.0`, `NODE_ENV=production`, `DATABASE_URL` (Session pooler de Supabase), `JWT_SECRET`, `JWT_EXPIRES_IN=8h`, `CORS_ORIGINS=https://stockcolor.onrender.com`. `DIRECT_URL` no se configura en Render.

Las migraciones se ejecutan manualmente con `prisma migrate deploy` desde desarrollo; Render Free no tiene pre-deploy.

## Documentación

La especificación completa vive en `odd/` (empezar por `odd/README.md`). Incluye contexto, modelo de datos, reglas de cuenta corriente, stock, importación, API, UI, seguridad, despliegue y criterios de verificación.

## Privacidad

`doc/` está ignorado por git: contiene la planilla con datos personales de clientas y no se versiona. Nunca se commitean `.env` ni credenciales.
