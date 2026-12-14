// Armado y escritura del reporte JSON de una corrida de importación.
// La ruta vive en `import-reports/` del repo (ya ignorado por git).

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const DIRECTORIO_REPORTES = 'import-reports';
const INTENTOS_MAXIMOS = 100;

function dosDigitos(valor) {
  return String(valor).padStart(2, '0');
}

/** Marca de tiempo local para el nombre del archivo: YYYYMMDD-HHmmss. */
export function marcaDeTiempo(fecha = new Date()) {
  return (
    `${fecha.getFullYear()}${dosDigitos(fecha.getMonth() + 1)}${dosDigitos(fecha.getDate())}` +
    `-${dosDigitos(fecha.getHours())}${dosDigitos(fecha.getMinutes())}${dosDigitos(fecha.getSeconds())}`
  );
}

/** Ruta relativa al repo con separadores POSIX, para no filtrar rutas absolutas. */
export function rutaRelativa(repoRoot, rutaAbsoluta) {
  return path.relative(repoRoot, rutaAbsoluta).split(path.sep).join('/');
}

/**
 * Escribe el reporte y devuelve su ruta absoluta y relativa.
 * Si dos corridas caen en el mismo segundo, agrega un sufijo numérico.
 */
export function escribirReporte({ repoRoot, sha256, reporte, fecha = new Date() }) {
  const directorio = path.join(repoRoot, DIRECTORIO_REPORTES);
  mkdirSync(directorio, { recursive: true });

  const marca = marcaDeTiempo(fecha);
  const prefijoHash = String(sha256 ?? '').slice(0, 12);
  if (prefijoHash.length !== 12) {
    throw new Error('El SHA-256 del archivo no tiene los 12 caracteres mínimos para el reporte.');
  }

  let rutaAbsoluta = path.join(directorio, `${marca}-${prefijoHash}.json`);
  for (let intento = 2; existsSync(rutaAbsoluta) && intento <= INTENTOS_MAXIMOS; intento++) {
    rutaAbsoluta = path.join(directorio, `${marca}-${prefijoHash}-${intento}.json`);
  }

  const contenido = `${JSON.stringify(reporte, null, 2)}\n`;
  writeFileSync(rutaAbsoluta, contenido, { encoding: 'utf8', flag: 'w' });

  return { rutaAbsoluta, rutaRelativa: rutaRelativa(repoRoot, rutaAbsoluta), marca };
}
