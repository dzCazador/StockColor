// Lectura de solo lectura del libro `doc/Peluqueras.xls` con SheetJS.
// Extrae `Valores` (resumen de clientas) y el ledger (L:O) de cada hoja de
// clienta. No escribe el archivo ni toca la base de datos.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import XLSX from 'xlsx';

import {
  COLUMNAS_LEDGER,
  COLUMNAS_VALORES,
  FECHAS_DE_REFERENCIA,
  HOJA_VALORES,
} from './datos.mjs';
import {
  fechaIsoDesdeValor,
  normalizarConcepto,
  normalizarNombre,
  parsearImporte,
} from './normalizar.mjs';

const CONCEPTO_POR_DEFECTO = 'Movimiento importado';

function crearError(codigo, mensaje, extra = {}) {
  return { codigo, mensaje, ...extra };
}

function celda(hoja, fila0, columna0) {
  if (!hoja) return undefined;
  return hoja[XLSX.utils.encode_cell({ r: fila0, c: columna0 })];
}

function rangoDe(hoja) {
  const referencia = hoja?.['!ref'];
  if (typeof referencia !== 'string' || referencia === '') return null;
  try {
    return XLSX.utils.decode_range(referencia);
  } catch {
    return null;
  }
}

function textoDeCelda(celdaXls) {
  if (!celdaXls || celdaXls.v === undefined || celdaXls.v === null) return null;
  if (typeof celdaXls.v === 'string') return celdaXls.v;
  if (typeof celdaXls.v === 'number' || typeof celdaXls.v === 'boolean') {
    return String(celdaXls.v);
  }
  return null;
}

/**
 * Lee los bytes del archivo, calcula su SHA-256 y abre el libro en memoria.
 * `cellDates: false` deja las fechas como seriales numéricos, que es lo que
 * el contrato espera.
 */
export function leerArchivo(rutaAbsoluta) {
  const bytes = readFileSync(rutaAbsoluta);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const libro = XLSX.read(bytes, {
    type: 'buffer',
    cellDates: false,
    cellNF: false,
    cellFormula: false,
  });
  return { sha256, libro, hojas: libro.SheetNames.slice() };
}

/**
 * Verifica fechas de referencia conocidas del archivo. Detecta conversiones
 * equivocadas por época o zona horaria antes de construir cualquier plan.
 */
export function verificarFechasDeReferencia(libro) {
  const fallas = [];
  for (const referencia of FECHAS_DE_REFERENCIA) {
    const hoja = libro.Sheets[referencia.hoja];
    const celdaFecha = celda(hoja, referencia.fila - 1, COLUMNAS_LEDGER.fecha);
    const serial = celdaFecha ? celdaFecha.v : null;
    const obtenido = fechaIsoDesdeValor(serial);
    if (obtenido !== referencia.esperado) {
      fallas.push({
        hoja: referencia.hoja,
        fila: referencia.fila,
        serial,
        esperado: referencia.esperado,
        obtenido,
      });
    }
  }
  return { ok: fallas.length === 0, fallas };
}

/**
 * Lee el resumen de clientas de `Valores` (B:E): nombre, saldo, fecha y días.
 * Saltea el título `PELUQUERAS`, la fila de total `SALDO` y las filas vacías.
 */
export function leerValores(libro, normalizarTexto) {
  const hoja = libro.Sheets[HOJA_VALORES];
  const clientas = [];
  const errores = [];
  let totalDeclarado = null;
  let filaTotal = null;

  if (!hoja) {
    return {
      clientas,
      errores: [crearError('hoja-valores-ausente', 'El libro no tiene la hoja `Valores`.')],
      totalDeclarado,
      filaTotal,
    };
  }

  const rango = rangoDe(hoja);
  if (!rango) {
    return {
      clientas,
      errores: [crearError('hoja-valores-vacia', 'La hoja `Valores` no tiene rango de datos.')],
      totalDeclarado,
      filaTotal,
    };
  }

  const vistos = new Map();

  for (let fila0 = rango.s.r; fila0 <= rango.e.r; fila0++) {
    const celdaNombre = celda(hoja, fila0, COLUMNAS_VALORES.nombre);
    // Solo un texto no vacío es un nombre de clienta; una celda numérica o
    // vacía se saltea sin crear clientas fantasma.
    const nombreCrudo =
      celdaNombre && typeof celdaNombre.v === 'string' ? celdaNombre.v : null;
    const nombre = normalizarNombre(nombreCrudo);
    if (nombre === null) continue;

    const nombreEnMayusculas = nombre.toUpperCase();
    if (nombreEnMayusculas === 'PELUQUERAS') continue;

    const celdaSaldo = celda(hoja, fila0, COLUMNAS_VALORES.saldo);

    if (nombreEnMayusculas === 'SALDO') {
      totalDeclarado = parsearImporte(celdaSaldo ? celdaSaldo.v : null);
      filaTotal = fila0 + 1;
      continue;
    }

    const saldo = parsearImporte(celdaSaldo ? celdaSaldo.v : null);
    if (saldo === null) {
      errores.push(
        crearError(
          'fila-valores-sin-saldo',
          `La clienta "${nombre}" no tiene saldo numérico en Valores; no se crea.`,
          { hoja: HOJA_VALORES, fila: fila0 + 1 },
        ),
      );
      continue;
    }

    const celdaFecha = celda(hoja, fila0, COLUMNAS_VALORES.fecha);
    const fechaIso = fechaIsoDesdeValor(celdaFecha ? celdaFecha.v : undefined);
    if (celdaFecha && fechaIso === null) {
      errores.push(
        crearError(
          'fecha-valores-invalida',
          `La clienta "${nombre}" tiene una fecha inválida en Valores.`,
          { hoja: HOJA_VALORES, fila: fila0 + 1 },
        ),
      );
      continue;
    }

    const celdaDias = celda(hoja, fila0, COLUMNAS_VALORES.dias);
    const dias =
      celdaDias && typeof celdaDias.v === 'number' && Number.isFinite(celdaDias.v)
        ? celdaDias.v
        : null;

    const nombreNormalizado = normalizarTexto(nombre);
    if (nombreNormalizado === '') {
      errores.push(
        crearError(
          'nombre-no-normalizable',
          `La clienta "${nombre}" no se puede normalizar.`,
          { hoja: HOJA_VALORES, fila: fila0 + 1 },
        ),
      );
      continue;
    }

    if (vistos.has(nombreNormalizado)) {
      errores.push(
        crearError(
          'clienta-duplicada',
          `La clienta "${nombre}" (${nombreNormalizado}) aparece más de una vez en Valores: ` +
            `filas ${vistos.get(nombreNormalizado)} y ${fila0 + 1}.`,
          { hoja: HOJA_VALORES, fila: fila0 + 1 },
        ),
      );
      continue;
    }
    vistos.set(nombreNormalizado, fila0 + 1);

    clientas.push({
      nombre,
      nombreNormalizado,
      saldo,
      fechaIso,
      dias,
      fila: fila0 + 1,
    });
  }

  return { clientas, errores, totalDeclarado, filaTotal };
}

/**
 * Lee el ledger (L:O) de una hoja de clienta. La fila de etiquetas
 * (`Fecha`/`Importe`/`Saldo`) está en fila 1, 2 o 3 según la hoja y se saltea
 * por contenido: cualquier fila cuya L no sea numérica no es un movimiento.
 * El saldo corrido O no se devuelve: no se persiste.
 */
export function leerHojaLedger(libro, nombreHoja) {
  const hoja = libro.Sheets[nombreHoja];
  const movimientos = [];
  const errores = [];
  let leidos = 0;
  let inversiones = 0;
  let filaEtiqueta = null;
  let fechaPrevia = null;

  if (!hoja) {
    return {
      filaEtiqueta,
      leidos,
      movimientos,
      errores: [
        crearError('hoja-ausente', `No existe la hoja "${nombreHoja}" en el libro.`, {
          hoja: nombreHoja,
        }),
      ],
      inversiones,
    };
  }

  const rango = rangoDe(hoja);
  if (!rango) {
    return {
      filaEtiqueta,
      leidos,
      movimientos,
      errores: [
        crearError('hoja-vacia', `La hoja "${nombreHoja}" no tiene rango de datos.`, {
          hoja: nombreHoja,
        }),
      ],
      inversiones,
    };
  }

  for (let fila0 = rango.s.r; fila0 <= rango.e.r; fila0++) {
    const celdaFecha = celda(hoja, fila0, COLUMNAS_LEDGER.fecha);
    const valorFecha = celdaFecha ? celdaFecha.v : undefined;

    // Fila de etiquetas: L = "Fecha" (sin importar mayúsculas ni acentos).
    if (typeof valorFecha === 'string') {
      if (normalizarConcepto(valorFecha) === 'fecha') {
        if (filaEtiqueta === null) filaEtiqueta = fila0 + 1;
        continue;
      }
      errores.push(
        crearError(
          'fila-ledger-fecha-invalida',
          'La columna L tiene texto donde se esperaba una fecha numérica; la fila no se importa.',
          { hoja: nombreHoja, fila: fila0 + 1, valor: valorFecha },
        ),
      );
      continue;
    }

    if (valorFecha === undefined || valorFecha === null || valorFecha === '') continue;

    const fechaIso = fechaIsoDesdeValor(valorFecha);
    if (fechaIso === null) {
      errores.push(
        crearError(
          'fecha-ledger-invalida',
          'La fecha del movimiento no es un serial de Excel ni una fecha reconocible; la fila no se importa.',
          { hoja: nombreHoja, fila: fila0 + 1, valor: valorFecha },
        ),
      );
      continue;
    }

    leidos++;

    const celdaImporte = celda(hoja, fila0, COLUMNAS_LEDGER.importe);
    const importe = parsearImporte(celdaImporte ? celdaImporte.v : null);
    if (importe === null) {
      errores.push(
        crearError(
          'fila-ledger-sin-importe',
          'El movimiento tiene fecha pero no un importe numérico válido; la fila no se importa.',
          { hoja: nombreHoja, fila: fila0 + 1 },
        ),
      );
      continue;
    }

    const celdaConcepto = celda(hoja, fila0, COLUMNAS_LEDGER.concepto);
    const conceptoOriginal = textoDeCelda(celdaConcepto);
    const concepto = normalizarNombre(conceptoOriginal) ?? CONCEPTO_POR_DEFECTO;

    if (fechaPrevia !== null && fechaIso < fechaPrevia) {
      inversiones++;
    }
    fechaPrevia = fechaIso;

    movimientos.push({
      fila: fila0 + 1,
      fecha: fechaIso,
      concepto,
      conceptoOriginal: conceptoOriginal ?? '',
      importe,
      conceptoVacio: concepto === CONCEPTO_POR_DEFECTO,
    });
  }

  return { filaEtiqueta, leidos, movimientos, errores, inversiones };
}
