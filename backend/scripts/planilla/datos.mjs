// Datos estáticos de la planilla legacy `doc/Peluqueras.xls`.
// Tabla de alias hoja → nombre en `Valores`, hojas que no se leen y clientas
// sin hoja de detalle. Son hechos del archivo, no resultados esperados.

export const HOJA_VALORES = 'Valores';

// Hojas presentes en el libro que no pertenecen a ninguna clienta.
export const HOJAS_IGNORADAS = Object.freeze(['Lista Precios', 'Hoja8']);

// El nombre de la hoja no coincide con el nombre de la clienta en `Valores`.
// La clave es el nombre exacto de la hoja tal como está en el libro.
export const ALIAS_HOJA_A_CLIENTE = Object.freeze([
  { hoja: 'Cintia Saavedra', cliente: 'Cintia' },
  { hoja: 'Cristina', cliente: 'Cristina Sepulveda' },
  { hoja: 'Pedro ', cliente: 'Pedro' },
  { hoja: 'GabyRocha', cliente: 'Gaby Rocha' },
  { hoja: 'RoxanaG', cliente: 'Roxana Gutierrez' },
  { hoja: 'LucasMercado', cliente: 'Lucas Mercado' },
]);

// Clientas con saldo en `Valores` y sin hoja de detalle: reciben un único
// asiento de apertura por el saldo informado. El importe y la fecha salen de
// `Valores`, nunca se simulan. Solo se crea si el saldo es distinto de cero.
export const APERTURAS_SIN_HOJA = Object.freeze([
  {
    cliente: 'Romy Fuentealba',
    concepto: 'Saldo inicial sin detalle',
    nota: 'Saldo informado en Valores; no hay detalle de movimientos. Revisar con la titular.',
  },
]);

// Clientas sin hoja y con saldo cero: se crean sin movimientos.
export const CLIENTAS_SIN_HOJA_SIN_MOVIMIENTOS = Object.freeze(['Graciela', 'Roxy', 'Marcia']);

// Casos conocidos que el reporte marca para revisión manual, no para fusionar.
export const POSIBLES_DUPLICADOS = Object.freeze([
  {
    clienteA: 'Roxy',
    clienteB: 'Roxana Gutierrez',
    motivo:
      'Roxy no tiene hoja ni saldo y Roxana Gutierrez tiene hoja con saldo. ' +
      'Falta confirmar con la titular si son la misma persona; no se fusionan.',
  },
]);

// Columnas 0-based de `Valores` (B:E).
export const COLUMNAS_VALORES = Object.freeze({ nombre: 1, saldo: 2, fecha: 3, dias: 4 });

// Columnas 0-based del ledger (L:O). O es saldo corrido de control, no se persiste.
export const COLUMNAS_LEDGER = Object.freeze({
  fecha: 11,
  concepto: 12,
  importe: 13,
  saldoCorrido: 14,
});

// Fechas de referencia para detectar errores de época/zona horaria al convertir
// seriales de Excel. Si no coinciden, el script aborta.
export const FECHAS_DE_REFERENCIA = Object.freeze([
  { hoja: 'Pedro ', fila: 4, esperado: '2020-05-25' },
  { hoja: 'GabyRocha', fila: 9, esperado: '2026-12-11' },
]);
