# ODD — StockColor

Especificación para desarrollo con agentes IA. **Todavía no hay código.**

Idioma: la documentación va en español (neutral/profesional). Los identificadores de código, rutas de API, variables de entorno y mensajes de commit van en inglés.

## Cómo leer esta carpeta

| Orden | Archivo | Qué define |
|---|---|---|
| 1 | `01-contexto-y-alcance.md` | Problema, usuarias, objetivos y qué queda fuera |
| 2 | `02-relevamiento-planilla.md` | Análisis real de `doc/Peluqueras.xls`: estructura, volúmenes, desvíos y alertas |
| 3 | `03-arquitectura-y-stack.md` | Stack, hosting gratuito y sus límites, decisiones técnicas |
| 4 | `04-modelo-de-datos.md` | Entidades, campos, relaciones, enums e índices |
| 5 | `05-cuenta-corriente.md` | Regla contable del ledger, signos, anulaciones y casos reales |
| 6 | `06-stock-productos.md` | Catálogo, variantes, stock actual/deseado, movimientos y reposición |
| 7 | `07-importacion-planilla.md` | Migración única de la planilla actual a la base |
| 8 | `08-seguridad-y-privacidad.md` | Roles, acceso, datos personales, respaldos y secretos |
| 9 | `09-api.md` | Contrato de endpoints |
| 10 | `10-frontend-ui.md` | Pantallas y patrones de interfaz |
| 11 | `11-reportes-y-operacion.md` | Saldos, aging, reposición y exportación CSV |
| 12 | `12-despliegue-y-operacion.md` | Render, Supabase, variables de entorno y operación |
| 13 | `13-verificacion-y-criterios.md` | Criterios de aceptación y checks |
| — | `decisiones-abiertas.md` | Puntos pendientes de confirmación con defaults aplicados |
| — | `tasks/entorno-base.md` | Documento de feature con el plan de tareas (ODD) |

## Reglas heredadas de schoolTracker

- Stack: backend NestJS 12 (ESM) + Prisma 5.22 + PostgreSQL (Supabase), JWT propio con argon2, validación de entorno con Joi, Swagger en `/api`, oxlint. Frontend Next.js 16.3.5 App Router con `output: "export"` (export estático servido por el backend), React 19.2.8, Tailwind v4 CSS-first (sin `tailwind.config`), radix-ui, class-variance-authority, clsx, lucide-react, sonner.
- Deploy: un solo Web Service en Render Free (Oregon) sirviendo API + export estático; Supabase Postgres; migraciones manuales. Sin Docker, sin CI, sin Vercel.
- Sin tests automatizados generados por el agente. La verificación se hace con build, lint, typecheck y checklist manual.
- Sin impresión desde la app. Si hace falta un archivo, se exporta (CSV).
- Sin `window.confirm`: confirmaciones con `ConfirmDialog` (`AlertDialog` de radix); feedback con `toast` (sonner).
- Respuesta de API exitosa `{ success: true, data, meta? }`; error `{ code: 'SCREAMING_CODE', message }`; `meta = { total, limit, offset }` en listados.
- Variables de entorno validadas con Joi al arranque (`allowUnknown: true`); cada variable nueva se agrega en tres lugares: esquema, lectura y `.env.example`.

## Cómo se usa con agentes

1. El orquestador lee `tasks/entorno-base.md` y toma la siguiente tarea sin marcar (T-01 a T-07).
2. Cada worker recibe la tarea, los specs que referencia y sus "Allowed edit surfaces".
3. Al terminar, la tarea se marca solo con evidencia observada (build, lint, smoke manual).
4. Los cambios de alcance se registran en el documento de feature, no en un plan paralelo.
