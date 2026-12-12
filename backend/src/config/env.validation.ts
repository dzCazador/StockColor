import Joi from 'joi';

const POSTGRES_URL = /^postgres(ql)?:\/\//i;

const EXPIRES_IN = /^\d+(\.\d+)?\s*(ms|milliseconds?|s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|weeks?|y|years?)?$/i;

const VERDADEROS = ['1', 'si', 'true', 'on', 'enabled'];

/**
 * Booleano de entorno. Evita `Joi.boolean()`: solo acepta true/false,
 * mientras el proyecto también acepta 1/0, si/no, on/off y enabled.
 */
const flag = (porDefecto = ''): Joi.StringSchema =>
  Joi.string()
    .trim()
    .lowercase()
    .allow('', '1', '0', 'si', 'no', 'true', 'false', 'on', 'off', 'enabled')
    .default(porDefecto);

export const esVerdadero = (valor: string | undefined): boolean =>
  VERDADEROS.includes((valor ?? '').trim().toLowerCase());

export const envSchema = Joi.object({
  // --- Servidor ---------------------------------------------------------------
  PORT: Joi.number().port().default(4000),
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),

  // --- Base de datos (Supabase Postgres) --------------------------------------
  // DIRECT_URL es obligatoria para las migraciones de Prisma (conexión directa, sin pooler).
  DATABASE_URL: Joi.string()
    .trim()
    .pattern(POSTGRES_URL, 'formato postgresql://usuario:clave@host:puerto/base')
    .required(),
  DIRECT_URL: Joi.string()
    .trim()
    .pattern(POSTGRES_URL, 'formato postgresql://usuario:clave@host:puerto/base')
    .required(),

  // --- Autenticación ----------------------------------------------------------
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().trim().pattern(EXPIRES_IN).default('8h'),
  CORS_ORIGINS: Joi.string().trim().min(1).required(),

  // --- Documentación ----------------------------------------------------------
  SWAGGER_HABILITADO: flag(),

  // --- Frontend estático (servicio único) ------------------------------------
  // Ruta al build exportado del frontend (frontend/out). Opcional: por defecto se
  // resuelve relativo al backend compilado. Si no existe, la API sigue funcionando.
  FRONTEND_DIST: Joi.string().trim().allow('').optional(),
});

/**
 * `allowUnknown: true` evita que variables del sistema (APPDATA, USERNAME, ...)
 * hagan fallar el arranque. `abortEarly: false` reporta todas las variables inválidas juntas.
 */
export const envValidationOptions = {
  libraryOptions: {
    allowUnknown: true,
    abortEarly: false,
    convert: true,
  } satisfies Joi.ValidationOptions,
};
