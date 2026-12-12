# 08 — Seguridad y privacidad

## Autenticación

- Login con usuario y contraseña (`POST /api/auth/login`).
- Contraseñas con **argon2id**. Nunca en claro, nunca en logs.
- JWT en `Authorization: Bearer`, expiración configurable (`JWT_EXPIRES_IN`, default `8h`).
- Secreto `JWT_SECRET` de al menos 32 caracteres, distinto por ambiente.
- Límite de intentos de login: 5 por minuto por IP (throttler de Nest). Respuesta genérica "Credenciales inválidas", sin revelar si falló el usuario o la clave.
- Guard JWT global. Solo `POST /api/auth/login` y `GET /api/health` son públicos.
- Logout: el cliente borra el token de `sessionStorage`. El JWT no se revoca antes de expirar (limitación aceptada en v1).

## Cuentas y roles

| Cuenta | Rol | Para qué |
|---|---|---|
| Titular | `ADMIN` | Acceso total: clientas, movimientos, comprobantes, stock, importaciones, auditoría y usuarios |
| Cuenta de consulta (futura) | `CONSULTA` | Solo lectura de clientas, movimientos y reportes. No se crea en v1 |

| Acción | `ADMIN` | `CONSULTA` |
|---|---:|---:|
| Ver clientas y saldos | Sí | Sí |
| Ver movimientos y comprobantes | Sí | Sí |
| Crear/editar clientas | Sí | No |
| Crear movimientos | Sí | No |
| Anular movimientos | Sí | No |
| Cargar/editar comprobantes | Sí | No |
| Ejecutar importación | Sí | No |
| Ver auditoría | Sí | No |
| Gestionar usuarios | Sí | No |

La cuenta `ADMIN` es la más sensible: puede crear usuarios y ver auditoría. Su clave se cambia al primer ingreso real.

## Contraseñas

- Hash con argon2id.
- No se almacenan contraseñas reversibles.
- El alta de la cuenta inicial se hace por script de consola (`backend/scripts/create-admin.mjs`), no por endpoint público.
- Cambio/restablecimiento de clave: solo `ADMIN` (endpoint previsto; puede quedar pendiente de UI en v1, ver `decisiones-abiertas.md`).

## Sesión

- Token JWT firmado por backend.
- Almacenamiento en frontend: `sessionStorage` con clave `sc.session`.
- Sin refresh token en v1: al vencer, la usuaria vuelve a iniciar sesión.
- El frontend no adjunta token en rutas públicas y limpia sesión ante `401`.

## Acceso a datos

- Toda ruta de negocio exige JWT válido, salvo login y health.
- El rol se valida en backend con `@Roles()`.
- La UI oculta acciones no permitidas, pero la API es la fuente de autorización.
- No hay acceso anónimo a datos de clientas, saldos ni auditoría.

## Datos personales y Ley 25.326

La app guarda datos mínimos de clientas para operar una cuenta corriente.

- Datos permitidos en v1: nombre, alias, teléfono, historial de movimientos y comprobantes.
- No se cargan DNI, domicilio completo, datos de salud ni datos sensibles innecesarios.
- Los movimientos de stock no se editan ni borran: toda corrección entra como nuevo `StockMovement` auditado.
- La base de datos y los respaldos deben tratarse como información personal.
- En Argentina rige la Ley 25.326 de protección de datos personales. La spec aplica minimización: guardar solo lo necesario para la cuenta corriente.
- `doc/Peluqueras.xls` contiene datos reales y no se versiona (`.gitignore`).
- Los reportes de importación pueden contener nombres y montos; tampoco se versionan.

Nada de esto reemplaza asesoramiento legal.

## Auditoría

Se registra en `AuditLog`:

- `LOGIN` (éxito y fracaso, sin contraseña).
- `CREAR` / `MODIFICAR` / `ELIMINAR` sobre clientas, movimientos (anulación), comprobantes, productos/variantes, movimientos de stock y usuarios.
- `IMPORTAR` en corridas de importación.

Reglas:
- Visible solo para `ADMIN`.
- Sin contenido de tokens, sin contraseñas, sin secretos.
- `detalle` JSON guarda solo campos relevantes (antes/después resumido cuando aplica).
- Las operaciones críticas registran auditoría en la misma transacción que el cambio.

## Secretos

- Todo secreto va en variables de entorno. `.env` en `.gitignore`. Se versiona solo `.env.example` sin valores reales.
- `JWT_SECRET` y credenciales de base nunca van al frontend.
- `NEXT_PUBLIC_*` no se usa para secretos.
- No se commitean credenciales de Supabase, Render ni tokens.

## Transporte, CORS y rate limit

- HTTPS en producción (Render).
- CORS: en producción frontend y API comparten el mismo origen (servicio único). `CORS_ORIGINS` se usa para desarrollo local (`http://localhost:3000`). Nunca `origin: true`.
- Rate limit en login: 5 intentos por minuto por IP.
- Swagger desactivado en producción por defecto (`SWAGGER_HABILITADO=false`).
- Cabeceras básicas de seguridad en respuestas del frontend/servicio (sin exponer detalles internos).

## Respaldos

Supabase Free no provee backups automáticos garantizados para este flujo.

1. **Base**: exportación manual periódica (`pg_dump` o export del panel) antes de cambios importantes y con frecuencia semanal cuando esté en uso.
2. **Archivo fuente**: conservar `doc/Peluqueras.xls` fuera del repo en un respaldo local.
3. **Prueba de restauración**: al menos una vez antes de depender de la app para operación diaria.
4. **Reportes de importación**: conservar los JSON de corridas relevantes fuera del equipo si se usan para auditoría.

Procedimiento operativo en `12-despliegue-y-operacion.md`.

## Riesgos conocidos

| Riesgo | Mitigación |
|---|---|
| Clave de `ADMIN` filtrada | Clave fuerte, cambio al primer ingreso, rate limit de login, auditoría |
| Token robado de `sessionStorage` | Expiración de 8 h, logout al cerrar flujo, HTTPS, sin refresh token persistente |
| Carga errónea de movimiento | Anulación por contraasiento con nota y auditoría; no borrado físico |
| Duplicación de clientas por nombre | `nombreNormalizado` único + revisión de casos detectados en importación |
| Pérdida de base en Supabase Free | Backups manuales y prueba de restauración |
| Proyecto Supabase pausado por inactividad | Reactivar desde panel; uso periódico evita pausa |
| Datos reales en archivos locales | `doc/` e `import-reports/` ignorados por git |
| Discrepancia histórica de comprobantes | Estado `REVISAR` y conciliación manual; el saldo no usa comprobantes |


