/**
 * Zona horaria de operación del negocio. El servidor (Render) corre en UTC, así
 * que "hoy" y los cortes de día deben calcularse en la zona local de la
 * peluquería: de lo contrario, un movimiento cargado después de las 21:00
 * (UTC-3) quedaría fechado en el día siguiente.
 */
export const ZONA_OPERACION = 'America/Argentina/Buenos_Aires';

/**
 * Fecha calendario de hoy en la zona de operación, representada como `Date` a
 * medianoche UTC. Es el mismo criterio que usa `@db.Date` y
 * `parsearFechaSoloDia`, así que se puede comparar y persistir sin conversión.
 */
export function hoyOperacion(): Date {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_OPERACION,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const obtener = (tipo: Intl.DateTimeFormatPartTypes): number => {
    const parte = partes.find((item) => item.type === tipo);
    return Number(parte?.value ?? 0);
  };

  return new Date(Date.UTC(obtener('year'), obtener('month') - 1, obtener('day')));
}
