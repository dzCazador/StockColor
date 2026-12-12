# 12 — Despliegue y operación

## Piezas

| Pieza | Servicio | Plan |
|---|---|---|
| API + frontend estático (servicio único) | Render Web Service (Node) | Free, región Oregon |
| Base PostgreSQL | Supabase | Free |
| Archivos | No aplica en v1 | — |

El frontend se construye como export estático de Next (`output: 'export'`, carpeta `frontend/out`) y lo sirve el mismo backend Nest. No se usa Vercel. No se usa Render Postgres (la base es Supabase).

## Variables de entorno

Solo nombres y propósito. Los valores nunca se versionan.

### Backend (Render)

| Variable | Propósito |
|---|---|
| `PORT` | Puerto HTTP del servicio (Render lo inyecta; default local 3001) |
| `NODE_ENV` | `development`, `test` o `production` |
| `DATABASE_URL` | Conexión de Prisma para runtime (pooler de Supabase, puerto 6543) |
| `DIRECT_URL` | Conexión directa para migraciones Prisma (5432). Usar desde máquina de desarrollo, no en Render |
| `JWT_SECRET` | Secreto de firma JWT (32+ caracteres) |
| `JWT_EXPIRES_IN` | Duración del token (default `8h`) |
| `CORS_ORIGINS` | Orígenes permitidos en desarrollo local (`http://localhost:3000`). En producción mismo origen |
| `SWAGGER_HABILITADO` | `true`/`false` para exponer Swagger |
| `FRONTEND_DIST` | (Opcional) Ruta al build estático (`frontend/out`). Por defecto se resuelve relativo al backend compilado |

Todas se validan con Joi al arranque (`allowUnknown: true`). Si falta una obligatoria, el servicio no levanta y el error indica cuál.

`.env.example` versionado sin valores reales. `.env` ignorado.

## Procedimiento de despliegue

1. **Supabase**: crear proyecto (región cercana; default recomendado: la más cercana disponible, ver decisiones-abiertas #12). Guardar contraseña de base en gestor seguro.
2. **Base**: obtener `DATABASE_URL` (pooler 6543) y `DIRECT_URL` (directa 5432).
3. **Migraciones**: aplicar con `prisma migrate deploy` desde máquina de desarrollo usando `DIRECT_URL`.
4. **Usuario inicial**: crear `ADMIN` con `backend/scripts/create-admin.mjs` (o comando equivalente). La clave inicial se cambia al primer ingreso real.
5. **Render**: crear Web Service desde el repositorio GitHub.
   - Root directory: raíz del repo (`.`)
   - Region: Oregon
   - Runtime: Node
   - Build command: `npm --prefix frontend ci --include=dev && NODE_ENV=production npm --prefix frontend run build && cd backend && npm ci --include=dev && npx prisma generate && npm run build`
   - Start command: `npm --prefix backend run start:prod`
   - Health check path: `/api/health`
6. **Variables en Render**: cargar las variables de la tabla (no cargar `DIRECT_URL`).
7. **Smoke test**: ejecutar checklist de `13-verificacion-y-criterios.md`.

Notas:
- `--include=dev` es obligatorio porque Render puede omitir devDependencies necesarias para build (`prisma`, `typescript`, `@nestjs/cli`).
- `NODE_ENV=production` en el build del frontend evita errores de prerender en export estático.
- Render Free no tiene pre-deploy command: las migraciones son manuales.

## Migraciones manuales

Se ejecutan desde la máquina de desarrollo, no en Render Free.

```bash
cd backend
npx prisma migrate deploy
```

Requisitos:
- `DIRECT_URL` apuntando a la base Supabase.
- Backup previo si hay datos reales.
- Verificar `prisma migrate status` antes y después.

Si la conexión directa falla por IPv6, usar el pooler en modo sesión (5432) como `DIRECT_URL`.

## Operación diaria

- **Cold start**: Render Free duerme el servicio tras ~15 minutos sin tráfico. El primer request puede tardar ~1 minuto.
- **Pausa de Supabase**: el plan Free puede pausar el proyecto por inactividad. Si la app responde error de base, reactivar desde el panel.
- **Monitoreo mínimo**: revisar `/api/health` y el panel de Render/Supabase ante errores.
- **Importación**: correr script `backend/scripts/importar-planilla.mjs` solo desde entorno controlado y conservar reporte JSON.

## Respaldos

| Qué | Cómo | Frecuencia | Dónde |
|---|---|---|---|
| Base de datos | Export lógico (`pg_dump` o export Supabase) | Semanal y antes de migraciones | Almacenamiento local seguro fuera del repo |
| Archivo fuente XLS | Copia de `doc/Peluqueras.xls` | Antes de importar y ante cambios | Almacenamiento local seguro |
| Reportes de importación | Copia de `import-reports/*.json` | Cada corrida relevante | Almacenamiento local seguro |
| Variables de entorno | Gestor de contraseñas | Al crear/cambiar | Gestor de contraseñas |

Prueba de restauración: restaurar un backup en una base de prueba y verificar saldos de clientas de control.

## Costos y límites

| Concepto | Costo esperado |
|---|---:|
| Render Web Service Free | $0 |
| Supabase Free | $0 |
| Dominio propio (opcional) | Costo anual externo |

Límites relevantes:
- Render Free: 512 MB RAM, sleep por inactividad, 750 h/mes.
- Supabase Free: 500 MB DB, egress limitado, pausa por inactividad, sin backups automáticos.

Si el uso crece, el primer upgrade razonable es Supabase Pro; evaluar Render Starter solo si el cold start afecta la operación.

## Cold start

Comportamiento esperado:
- Primera carga tras inactividad: lenta (hasta ~1 min).
- Requests siguientes: normales mientras haya actividad.

Mitigación opcional (no implementada): ping externo a `/api/health`. Consume horas del plan.

## Actualizaciones

- Dependencias: revisión mensual, sin saltos mayores innecesarios.
- Cambios de schema: migración Prisma versionada en `backend/prisma/migrations/`.
- Antes de desplegar un cambio con migración: backup + `migrate deploy` manual + smoke test.
- No usar `prisma migrate dev` contra la base de producción.

