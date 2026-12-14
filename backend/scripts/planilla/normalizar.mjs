// Normalización de valores de la planilla: fechas seriales de Excel, importes
// en formato ARS, nombres, conceptos y clasificación de movimientos.
// Sin dependencias de Prisma ni de la base de datos.

const MS_POR_DIA = 86_400_000;

// Excel (sistema 1900) cuenta desde 1899-12-30 por el bug del 29/02/1900.
// Para seriales > 60 esta base da la fecha calendario correcta.
const EPOCH_UTC_MS = Date.UTC(1899, 11, 30);
const SERIAL_MAXIMO = 2_958_465; // 9999-12-31

export const TIPOS_MOVIMIENTO = Object.freeze(['COMPRA', 'PAGO', 'AJUSTE']);
export const MEDIOS_PAGO = Object.freeze([
  'TRANSFERENCIA',
  'MERCADO_PAGO',
  'TARJETA',
  'EFECTIVO',
  'OTRO',
]);

export const ALERTA_CLASIFICACION_POR_SIGNO = 'clasificacion-inferida-por-signo';

function dosDigitos(valor) {
  return String(valor).padStart(2, '0');
}

/** Redondeo half-up (alejado de cero) a 2 decimales, sin arrastrar -0. */
export function redondear2(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return null;
  const signo = valor < 0 ? -1 : 1;
  const centavos = Math.round((Math.abs(valor) + Number.EPSILON) * 100);
  const resultado = (signo * centavos) / 100;
  return Object.is(resultado, -0) ? 0 : resultado;
}

/** Importe como string con signo y exactamente 2 decimales, apto para el reporte. */
export function formatearImporte(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return null;
  return valor.toFixed(2);
}

/** Convierte una fecha calendario (año, mes 1-based, día) a ISO UTC. */
function isoDesdePartes(anio, mes, dia) {
  if (!Number.isInteger(anio) || !Number.isInteger(mes) || !Number.isInteger(dia)) return null;
  if (anio < 1900 || anio > 9999 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    return null;
  }
  return `${anio}-${dosDigitos(mes)}-${dosDigitos(dia)}`;
}

/** Fecha ISO (YYYY-MM-DD) desde un serial de Excel, sistema 1900. */
export function fechaDesdeSerialExcel(serial) {
  if (typeof serial !== 'number' || !Number.isFinite(serial)) return null;
  const dias = Math.floor(serial);
  if (dias < 0 || dias > SERIAL_MAXIMO) return null;
  const fecha = new Date(EPOCH_UTC_MS + dias * MS_POR_DIA);
  if (Number.isNaN(fecha.getTime())) return null;
  return fecha.toISOString().slice(0, 10);
}

/** Fecha ISO desde un objeto Date: se toma su fecha calendario, sin corrimiento. */
function fechaDesdeDate(fecha) {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return null;
  return isoDesdePartes(fecha.getFullYear(), fecha.getMonth() + 1, fecha.getDate());
}

/** Fecha ISO desde texto dd/mm/yyyy o dd/mm/aa (soporte defensivo). */
export function fechaDesdeTexto(texto) {
  if (typeof texto !== 'string') return null;
  const coincidencia = texto.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!coincidencia) return null;
  const dia = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const anioCrudo = Number(coincidencia[3]);
  const anio = coincidencia[3].length <= 2 ? 2000 + anioCrudo : anioCrudo;
  return isoDesdePartes(anio, mes, dia);
}

/** Fecha ISO desde cualquier valor de celda soportado (número, Date o texto). */
export function fechaIsoDesdeValor(valor) {
  if (valor instanceof Date) return fechaDesdeDate(valor);
  if (typeof valor === 'number') return fechaDesdeSerialExcel(valor);
  if (typeof valor === 'string') return fechaDesdeTexto(valor);
  return null;
}

/**
 * Importe numérico desde una celda. Los números se aceptan con su signo real.
 * Los textos se limpian: `$` y espacios fuera, `(...)` negativo, `.` miles y
 * `,` decimales. Cualquier otro formato devuelve null (fila con error).
 */
export function parsearImporte(valor) {
  if (typeof valor === 'number') return redondear2(valor);
  if (typeof valor !== 'string') return null;

  let texto = valor.replace(/\$/g, '').replace(/\s+/g, '');
  if (texto === '') return null;

  let negativo = false;
  if (/^\(.*\)$/.test(texto)) {
    negativo = true;
    texto = texto.slice(1, -1);
  }
  if (texto.startsWith('-')) {
    negativo = true;
    texto = texto.slice(1);
  }

  if (texto.includes(',')) {
    // Formato ARS: punto de miles, coma decimal.
    texto = texto.replace(/\./g, '').replace(',', '.');
  } else if (texto.includes('.')) {
    // Un único punto sin coma: 3 dígitos finales = miles; si no, decimal.
    const grupos = texto.split('.');
    const ultimo = grupos[grupos.length - 1];
    if (grupos.length > 2 || ultimo.length === 3) texto = grupos.join('');
  }

  if (!/^\d+(?:\.\d+)?$/.test(texto)) return null;
  const numero = Number(texto);
  if (!Number.isFinite(numero)) return null;
  return redondear2(negativo ? -numero : numero);
}

/** Nombre visible: recorta extremos y colapsa espacios internos. Conserva casing. */
export function normalizarNombre(valor) {
  if (typeof valor !== 'string') return null;
  const limpio = valor.replace(/\s+/g, ' ').trim();
  return limpio === '' ? null : limpio;
}

/** Concepto para clasificar: minúsculas, sin acentos, espacios colapsados. */
export function normalizarConcepto(valor) {
  if (typeof valor !== 'string') return '';
  return valor
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function contieneToken(concepto, token) {
  return concepto.split(' ').includes(token);
}

/**
 * Medio de pago inferido del concepto normalizado, solo para PAGO.
 * El orden de las reglas es el del contrato: transferencia, mercado pago,
 * tarjeta, efectivo, otro.
 */
export function inferirMedioPago(concepto) {
  if (concepto.includes('transf')) return 'TRANSFERENCIA';
  if (concepto.includes('mp') || concepto.includes('mercado')) return 'MERCADO_PAGO';
  if (concepto.includes('tarjeta')) return 'TARJETA';
  if (
    concepto.includes('efectiv') ||
    /\befec/.test(concepto) ||
    contieneToken(concepto, 'ef') ||
    concepto.includes('entrega')
  ) {
    return 'EFECTIVO';
  }
  return 'OTRO';
}

/**
 * Clasifica un movimiento por concepto y usa el signo solo como desempate.
 * Devuelve { tipo, medioPago, motivoAjuste, alerta }.
 */
export function clasificarMovimiento(conceptoNormalizado, importe) {
  const concepto = conceptoNormalizado;
  const negativo = importe < 0;

  if (concepto.includes('restruct')) {
    return { tipo: 'COMPRA', medioPago: null, motivoAjuste: null, alerta: null };
  }

  if (concepto.includes('diferencia') || concepto.includes('dif compra')) {
    return {
      tipo: 'AJUSTE',
      medioPago: null,
      motivoAjuste: 'diferencia de compra',
      alerta: null,
    };
  }

  if (concepto.includes('saldo anterior') || concepto.includes('saldo compra')) {
    return {
      tipo: 'AJUSTE',
      medioPago: null,
      motivoAjuste: 'saldo arrastrado',
      alerta: null,
    };
  }

  const parecePago =
    concepto.includes('pago') ||
    concepto.includes('transf') ||
    concepto.includes('efectiv') ||
    concepto.includes('entrega') ||
    concepto.includes('bbva') ||
    concepto.includes('frances') ||
    concepto.includes('prov') ||
    contieneToken(concepto, 'mp') ||
    contieneToken(concepto, 'ef');

  if (parecePago) {
    return {
      tipo: 'PAGO',
      medioPago: inferirMedioPago(concepto),
      motivoAjuste: null,
      alerta: null,
    };
  }

  if (concepto.includes('compra')) {
    return { tipo: 'COMPRA', medioPago: null, motivoAjuste: null, alerta: null };
  }

  return {
    tipo: negativo ? 'PAGO' : 'COMPRA',
    medioPago: negativo ? inferirMedioPago(concepto) : null,
    motivoAjuste: null,
    alerta: ALERTA_CLASIFICACION_POR_SIGNO,
  };
}

/** Clave estable del ledger: planilla:<cliente>:<fecha>:<tipo>:<importe>:<ocurrencia>. */
export function construirImportKey({ clienteNormalizado, fecha, tipo, importe, ocurrencia }) {
  const importeTexto = formatearImporte(importe);
  if (!clienteNormalizado || !fecha || !tipo || importeTexto === null) return null;
  return `planilla:${clienteNormalizado}:${fecha}:${tipo}:${importeTexto}:${ocurrencia}`;
}

/** Clave estable del asiento de apertura: planilla-apertura:<cliente>. */
export function construirImportKeyApertura(clienteNormalizado) {
  if (!clienteNormalizado) return null;
  return `planilla-apertura:${clienteNormalizado}`;
}
