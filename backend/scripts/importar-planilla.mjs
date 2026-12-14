#!/usr/bin/env node
// Importación del histórico de `doc/Peluqueras.xls`.
//
// T-01: lector de solo lectura y dry-run. Lee el libro, arma el plan completo
// en memoria y escribe un reporte JSON. No escribe en la base de datos, no
// importa Prisma y nunca modifica el archivo fuente.
// T-02: escritura idempotente a la base. Modo --aplicar que crea/rea usa
// Client, LedgerEntry (con importKey único) e ImportRun.
//
// Dependencia: xlsx@0.20.3 como devDependency (instalado desde CDN SheetJS).
//
// Uso: node scripts/importar-planilla.mjs [opciones]
//   --dry-run   (por defecto) — lee y reporta sin escribir en DB.
//   --aplicar   — escribe a la base de datos (T-02). Sale con código 1 si falla.

import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { PrismaClient } from '@prisma/client';

import {
  ALIAS_HOJA_A_CLIENTE,
  APERTURAS_SIN_HOJA,
  CLIENTAS_SIN_HOJA_SIN_MOVIMIENTOS,
  HOJAS_IGNORADAS,
  HOJA_VALORES,
  POSIBLES_DUPLICADOS,
} from './planilla/datos.mjs';
import {
  leerArchivo,
  leerHojaLedger,
  leerValores,
  verificarFechasDeReferencia,
} from './planilla/lector.mjs';
import {
  clasificarMovimiento,
  construirImportKey,
  construirImportKeyApertura,
  formatearImporte,
  normalizarConcepto,
  normalizarNombre,
  ALERTA_CLASIFICACION_POR_SIGNO,
} from './planilla/normalizar.mjs';
import { escribirReporte, rutaRelativa } from './planilla/reporte.mjs';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const RUTA_ARCHIVO_POR_DEFECTO = path.join(REPO_ROOT, 'doc', 'Peluqueras.xls');
const MENSAJE_APLICAR = 'La escritura a la base se implementa en T-02.';
const MAXIMO_ERRORES_EN_PANTALLA = 8;

function centavos(valor) {
  return Math.round(valor * 100);
}

function leerArgumentos(argv) {
  const opciones = { modo: 'dry-run', archivo: null, ayuda: false, desconocidos: [] };

  for (const argumento of argv) {
    if (argumento === '--dry-run') {
      opciones.modo = 'dry-run';
    } else if (argumento === '--aplicar') {
      opciones.modo = 'aplicar';
    } else if (argumento === '--ayuda' || argumento === '--help' || argumento === '-h') {
      opciones.ayuda = true;
    } else if (argumento.startsWith('--archivo=')) {
      opciones.archivo = argumento.slice('--archivo='.length);
    } else {
      opciones.desconocidos.push(argumento);
    }
  }

  return opciones;
}

function imprimirAyuda() {
  console.log('Uso: node scripts/importar-planilla.mjs [opciones]');
  console.log('');
  console.log('Lee doc/Peluqueras.xls y genera un reporte JSON sin escribir en la base.');
  console.log('');
  console.log('Opciones:');
  console.log('  --dry-run             Lee y reporta sin escribir (modo por defecto).');
  console.log('  --aplicar             Escribe a la base de datos (T-02).');
  console.log('  --archivo=<ruta>      Archivo de entrada (por defecto doc/Peluqueras.xls).');
  console.log('  --ayuda, --help, -h   Muestra esta ayuda.');
}

async function cargarNormalizacion() {
  const RUTA_NORMALIZACION = path.join(REPO_ROOT, 'backend', 'dist', 'common', 'normalizacion.js');
  if (!existsSync(RUTA_NORMALIZACION)) {
    throw new Error(
      'No encontré backend/dist/common/normalizacion.js. Corré npm run build en backend primero.',
    );
  }

  const modulo = await import(pathToFileURL(RUTA_NORMALIZACION).href);
  if (typeof modulo.normalizarTexto !== 'function') {
    throw new Error(
      'backend/dist/common/normalizacion.js no exporta normalizarTexto. ' +
        'Corré npm run build en backend primero.',
    );
  }

  return modulo.normalizarTexto;
}

function estadoVacio() {
  return { hoja: null, alias: null, inversiones: 0, leidos: 0, movimientos: 0, importadoCentavos: 0 };
}

/**
 * Asegura que el client exista en la tabla Client.
 * Si ya existe (por nombreNormalizado), lo devuelve; si no, lo crea.
 * Retorna el cliente con su ID asignado.
 */
async function asegurarCliente(prisma, nombre, nombreNormalizado, alias, telefono) {
  if (!nombreNormalizado) {
    // Si no hay nombreNormalizado, normalizar el nombre sobre la marcha
    nombreNormalizado = normalizarNombre(nombre);
    if (!nombreNormalizado) {
      throw new Error('No se pudo normalizar el nombre: ' + nombre);
    }
  }
  const existente = await prisma.client.findFirst({
    where: { nombreNormalizado },
  });
  if (existente) {
    await prisma.client.update({
      where: { id: existente.id },
      data: {
        nombre,
        alias,
        telefono,
        activo: true,
      },
    });
    return existente;
  }
  const creado = await prisma.client.create({
    data: {
      nombre,
      nombreNormalizado,
      alias,
      telefono,
      activo: true,
    },
  });
  return creado;
}

/**
 * Construye el plan completo en memoria a partir del libro abierto:
 * clientas, resolución de hojas, movimientos clasificados, aperturas,
 * reconciliación por clienta y totales.
 */
function construirPlan({ libro, hojas, normalizarTexto }) {
  const errores = [];
  const alertas = [];

  const valores = leerValores(libro, normalizarTexto);
  const clientasValores = valores.clientas;
  errores.push(...valores.errores);

  const indiceClientas = new Map(clientasValores.map((clienta) => [clienta.nombreNormalizado, clienta]));
  const aliasPorHoja = new Map(ALIAS_HOJA_A_CLIENTE.map((alias) => [alias.hoja, alias.cliente]));
  const estadoPorCliente = new Map();
  const hojaPorCliente = new Map();
  const hojasDeClienta = [];

  for (const nombreHoja of hojas) {
    if (nombreHoja === HOJA_VALORES || HOJAS_IGNORADAS.includes(nombreHoja)) continue;

    const clientePorAlias = aliasPorHoja.get(nombreHoja);
    const nombreCliente = clientePorAlias ?? normalizarNombre(nombreHoja) ?? nombreHoja;
    const clienteNormalizado = normalizarTexto(nombreCliente);
    const clienta = indiceClientas.get(clienteNormalizado);

    if (!clienta) {
      errores.push({
        codigo: 'hoja-sin-clienta',
        hoja: nombreHoja,
        mensaje: `La hoja "${nombreHoja}" no corresponde a ninguna clienta de Valores (se buscó "${nombreCliente}"). No se ignora en silencio.`,
      });
      continue;
    }

    if (hojaPorCliente.has(clienteNormalizado)) {
      errores.push({
        codigo: 'clienta-con-varias-hojas',
        hoja: nombreHoja,
        mensaje: `La clienta "${clienta.nombre}" ya tiene la hoja "${hojaPorCliente.get(clienteNormalizado).hoja}" y aparece de nuevo en "${nombreHoja}".`,
      });
      continue;
    }

    const aliasVisible = normalizarNombre(nombreHoja) === clienta.nombre ? null : nombreHoja;
    hojaPorCliente.set(clienteNormalizado, {
      hoja: nombreHoja,
      clienta,
      aliasVisible,
      aliasResuelto: clientePorAlias !== undefined,
    });
    hojasDeClienta.push({ hoja: nombreHoja, clienta, aliasVisible });
  }

  const movimientos = [];
  const ocurrenciasPorCliente = new Map();
  let movimientosLeidos = 0;
  let totalMovimientosCentavos = 0;

  for (const item of hojasDeClienta) {
    const lectura = leerHojaLedger(libro, item.hoja);
    errores.push(...lectura.errores);
    movimientosLeidos += lectura.leidos;

    const estado = {
      hoja: item.hoja,
      alias: item.aliasVisible,
      inversiones: lectura.inversiones,
      leidos: lectura.leidos,
      movimientos: 0,
      importadoCentavos: 0,
    };
    estadoPorCliente.set(item.clienta.nombreNormalizado, estado);

    if (!ocurrenciasPorCliente.has(item.clienta.nombreNormalizado)) {
      ocurrenciasPorCliente.set(item.clienta.nombreNormalizado, new Map());
    }
    const ocurrencias = ocurrenciasPorCliente.get(item.clienta.nombreNormalizado);

    for (const movimiento of lectura.movimientos) {
      const clasificacion = clasificarMovimiento(
        normalizarConcepto(movimiento.concepto),
        movimiento.importe,
      );

      const claveOcurrencia = `${movimiento.fecha}|${clasificacion.tipo}|${formatearImporte(movimiento.importe)}`;
      const ocurrencia = ocurrencias.get(claveOcurrencia) ?? 0;
      ocurrencias.set(claveOcurrencia, ocurrencia + 1);

      const importKey = construirImportKey({
        clienteNormalizado: item.clienta.nombreNormalizado,
        fecha: movimiento.fecha,
        tipo: clasificacion.tipo,
        importe: movimiento.importe,
        ocurrencia,
      });

      if (importKey === null) {
        errores.push({
          codigo: 'import-key-invalida',
          hoja: item.hoja,
          fila: movimiento.fila,
          mensaje: 'No se pudo construir la clave estable del movimiento; la fila no se importa.',
        });
        continue;
      }

      let nota = null;
      if (clasificacion.tipo === 'AJUSTE') {
        const motivo = clasificacion.motivoAjuste ?? 'movimiento importado como ajuste';
        nota = `Motivo: ${motivo}. Concepto original: "${movimiento.concepto}".`;
      }

      if (movimiento.conceptoVacio) {
        alertas.push({
          codigo: 'concepto-vacio',
          cliente: item.clienta.nombre,
          hoja: item.hoja,
          fila: movimiento.fila,
          mensaje: 'El movimiento no tenía concepto; se usó "Movimiento importado".',
        });
      }

      if (clasificacion.alerta === ALERTA_CLASIFICACION_POR_SIGNO) {
        alertas.push({
          codigo: ALERTA_CLASIFICACION_POR_SIGNO,
          cliente: item.clienta.nombre,
          hoja: item.hoja,
          fila: movimiento.fila,
          mensaje: `El concepto "${movimiento.concepto}" no matchea ninguna regla; se clasificó como ${clasificacion.tipo} solo por el signo del importe.`,
        });
      }

      movimientos.push({
        clienteNormalizado: item.clienta.nombreNormalizado,
        cliente: item.clienta.nombre,
        fila: movimiento.fila,
        fecha: movimiento.fecha,
        concepto: movimiento.concepto,
        conceptoOriginal: movimiento.conceptoOriginal,
        tipo: clasificacion.tipo,
        importe: formatearImporte(movimiento.importe),
        medioPago: clasificacion.medioPago,
        nota,
        importKey,
      });

      estado.movimientos++;
      estado.importadoCentavos += centavos(movimiento.importe);
      totalMovimientosCentavos += centavos(movimiento.importe);
    }
  }

  const aperturas = [];
  const configAperturas = new Map(
    APERTURAS_SIN_HOJA.map((apertura) => [normalizarTexto(apertura.cliente), apertura]),
  );
  const aperturasAplicadas = new Set();
  let totalAperturasCentavos = 0;

  for (const clienta of clientasValores) {
    if (hojaPorCliente.has(clienta.nombreNormalizado)) continue;

    const config = configAperturas.get(clienta.nombreNormalizado);
    if (!config) {
      if (clienta.saldo !== 0) {
        errores.push({
          codigo: 'clienta-sin-hoja-con-saldo',
          cliente: clienta.nombre,
          mensaje: `"${clienta.nombre}" tiene saldo ${formatearImporte(clienta.saldo)} en Valores, no tiene hoja de detalle y no hay apertura configurada. No se inventan movimientos.`,
        });
      } else if (!CLIENTAS_SIN_HOJA_SIN_MOVIMIENTOS.includes(clienta.nombre)) {
        alertas.push({
          codigo: 'clienta-sin-hoja-nueva',
          cliente: clienta.nombre,
          mensaje: 'Clienta sin hoja y sin saldo no listada entre las conocidas; se crea sin movimientos.',
        });
      }
      continue;
    }

    aperturasAplicadas.add(clienta.nombreNormalizado);

    if (clienta.saldo === 0) {
      alertas.push({
        codigo: 'apertura-sin-saldo',
        cliente: clienta.nombre,
        mensaje: 'Hay apertura configurada pero el saldo en Valores es cero; no se crea asiento.',
      });
      continue;
    }

    if (clienta.fechaIso === null) {
      errores.push({
        codigo: 'apertura-sin-fecha',
        cliente: clienta.nombre,
        hoja: HOJA_VALORES,
        fila: clienta.fila,
        mensaje: 'La apertura necesita la fecha de Valores y la celda está vacía o es inválida.',
      });
      continue;
    }

    const importKey = construirImportKeyApertura(clienta.nombreNormalizado);
    if (importKey === null) {
      errores.push({
        codigo: 'apertura-key-invalida',
        cliente: clienta.nombre,
        mensaje: 'No se pudo construir la clave estable de la apertura.',
      });
      continue;
    }

    const estado = estadoPorCliente.get(clienta.nombreNormalizado) ?? estadoVacio();
    estado.importadoCentavos += centavos(clienta.saldo);
    estadoPorCliente.set(clienta.nombreNormalizado, estado);
    totalAperturasCentavos += centavos(clienta.saldo);

    aperturas.push({
      clienteNormalizado: clienta.nombreNormalizado,
      cliente: clienta.nombre,
      fecha: clienta.fechaIso,
      concepto: config.concepto,
      tipo: 'AJUSTE',
      importe: formatearImporte(clienta.saldo),
      nota: config.nota,
      importKey,
      revisar: true,
    });

    alertas.push({
      codigo: 'apertura-revisable',
      cliente: clienta.nombre,
      mensaje: `Apertura por ${formatearImporte(clienta.saldo)} sin detalle de movimientos; revisar con la titular.`,
    });
  }

  for (const [clienteNormalizado, config] of configAperturas) {
    if (aperturasAplicadas.has(clienteNormalizado)) continue;
    errores.push({
      codigo: 'apertura-sin-clienta',
      cliente: config.cliente,
      mensaje: 'Hay una apertura configurada para una clienta que no está en Valores.',
    });
  }

  for (const duplicado of POSIBLES_DUPLICADOS) {
    const clienteA = indiceClientas.get(normalizarTexto(duplicado.clienteA));
    const clienteB = indiceClientas.get(normalizarTexto(duplicado.clienteB));
    if (clienteA && clienteB) {
      alertas.push({
        codigo: 'posible-duplicado',
        clientes: [clienteA.nombre, clienteB.nombre],
        mensaje: duplicado.motivo,
      });
    }
  }

  const clientas = [];
  let totalSaldosCentavos = 0;
  let totalImportadoCentavos = 0;
  let clientasConHoja = 0;
  let clientasOk = 0;
  let clientasDif = 0;

  for (const clienta of clientasValores) {
    const estado = estadoPorCliente.get(clienta.nombreNormalizado) ?? estadoVacio();
    const saldoCentavos = centavos(clienta.saldo);
    const importadoCentavos = estado.importadoCentavos;
    const diferenciaCentavos = saldoCentavos - importadoCentavos;
    const estadoReconciliacion = diferenciaCentavos === 0 ? 'ok' : 'dif';

    totalSaldosCentavos += saldoCentavos;
    totalImportadoCentavos += importadoCentavos;
    if (estado.hoja !== null) clientasConHoja++;
    if (estadoReconciliacion === 'ok') {
      clientasOk++;
    } else {
      clientasDif++;
      errores.push({
        codigo: 'cuadre-no-coincide',
        cliente: clienta.nombre,
        hoja: estado.hoja,
        mensaje: `Valores informa ${formatearImporte(clienta.saldo)} y lo importado suma ${formatearImporte(importadoCentavos / 100)} (diferencia ${formatearImporte(diferenciaCentavos / 100)}).`,
      });
    }

    clientas.push({
      nombreNormalizado: clienta.nombreNormalizado,
      nombre: clienta.nombre,
      alias: estado.alias,
      hoja: estado.hoja,
      saldoValores: formatearImporte(clienta.saldo),
      saldoImportado: formatearImporte(importadoCentavos / 100),
      diferencia: formatearImporte(diferenciaCentavos / 100),
      movimientos: estado.movimientos,
      inversionesDeFecha: estado.inversiones,
      estado: estadoReconciliacion,
    });
  }

  if (valores.totalDeclarado !== null && centavos(valores.totalDeclarado) !== totalSaldosCentavos) {
    errores.push({
      codigo: 'total-valores-no-coincide',
      hoja: HOJA_VALORES,
      fila: valores.filaTotal,
      mensaje: `La fila SALDO de Valores dice ${formatearImporte(valores.totalDeclarado)} y la suma de las clientas es ${formatearImporte(totalSaldosCentavos / 100)}.`,
    });
  }

  const totalLedgerCentavos = totalMovimientosCentavos + totalAperturasCentavos;
  if (totalLedgerCentavos !== totalSaldosCentavos) {
    errores.push({
      codigo: 'total-general-no-cuadra',
      mensaje: `El ledger importable suma ${formatearImporte(totalLedgerCentavos / 100)} y Valores suma ${formatearImporte(totalSaldosCentavos / 100)}.`,
    });
  }

  if (totalImportadoCentavos !== totalLedgerCentavos) {
    errores.push({
      codigo: 'total-por-clienta-no-cuadra',
      mensaje: 'La suma de importes por clienta no coincide con el total de movimientos y aperturas.',
    });
  }

  const inversionesTotales = clientas.reduce((suma, clienta) => suma + clienta.inversionesDeFecha, 0);
  const hojasConInversiones = clientas.filter((clienta) => clienta.inversionesDeFecha > 0).length;
  const aliasResueltos = hojasDeClienta.filter((item) => aliasPorHoja.has(item.hoja)).length;
  const aliasVisibles = clientas.filter((clienta) => clienta.alias !== null).length;

  const resumen = {
    hojasLeidas: hojas.length,
    clientasEnValores: clientasValores.length,
    clientasConHoja,
    clientasSinHoja: clientasValores.length - clientasConHoja,
    movimientosLeidos,
    movimientosImportables: movimientos.length,
    ajustes: movimientos.filter((movimiento) => movimiento.tipo === 'AJUSTE').length,
    comprobantes: 0,
    alertas: alertas.length,
    errores: errores.length,
    totalSaldosValores: formatearImporte(totalSaldosCentavos / 100),
    totalImportesLedger: formatearImporte(totalLedgerCentavos / 100),
    totalImportesMovimientos: formatearImporte(totalMovimientosCentavos / 100),
    totalImportesAperturas: formatearImporte(totalAperturasCentavos / 100),
  };

  return {
    resumen,
    clientas,
    movimientos,
    aperturas,
    alertas,
    errores,
    clientasOk,
    clientasDif,
    hojasDeClienta: hojasDeClienta.length,
    inversionesTotales,
    hojasConInversiones,
    aliasResueltos,
    aliasVisibles,
    totalImportadoCentavos,
  };
}

function imprimirResumen({ plan, sha256, archivoRelativo, rutaReporte }) {
  const { resumen } = plan;

  console.log('Importación de planilla — dry-run (sin escrituras)');
  console.log(`Archivo: ${archivoRelativo}`);
  console.log(`SHA-256: ${sha256}`);
  console.log(
    `Hojas: ${resumen.hojasLeidas} en el libro; ${plan.hojasDeClienta} de clienta, 1 Valores, ${HOJAS_IGNORADAS.length} ignoradas`,
  );
  console.log(
    `Clientas: ${resumen.clientasEnValores} en Valores; ${resumen.clientasConHoja} con hoja, ${resumen.clientasSinHoja} sin hoja`,
  );
  console.log(
    `Movimientos: ${resumen.movimientosLeidos} leídos, ${resumen.movimientosImportables} importables; ajustes ${resumen.ajustes}; comprobantes ${resumen.comprobantes}`,
  );

  if (plan.aperturas.length === 0) {
    console.log('Aperturas: 0');
  } else {
    const detalle = plan.aperturas.map((apertura) => `${apertura.cliente} ${apertura.importe}`).join(', ');
    console.log(`Aperturas: ${plan.aperturas.length} (${detalle})`);
  }

  console.log(
    `Alias de hoja: ${plan.aliasResueltos} resueltos (${plan.aliasVisibles} con alias visible)`,
  );
  console.log(
    `Inversiones de fecha: ${plan.inversionesTotales} en ${plan.hojasConInversiones} hojas (se conserva el orden del archivo, no se ordena)`,
  );
  console.log(
    `Totales: Valores ${resumen.totalSaldosValores} | Ledger ${resumen.totalImportesLedger} (movimientos ${resumen.totalImportesMovimientos} + aperturas ${resumen.totalImportesAperturas})`,
  );

  const clientasConHoja = plan.clientas.filter((clienta) => clienta.hoja !== null);
  const clientasConHojaOk = clientasConHoja.filter((clienta) => clienta.estado === 'ok').length;
  console.log(
    `Cuadre: ${clientasConHojaOk}/${clientasConHoja.length} hojas de clienta ok; ${plan.clientasOk}/${plan.clientas.length} clientas ok (incluye sin hoja y aperturas); ${plan.clientasDif} con diferencia`,
  );

  console.log('Cuadre por clienta:');
  for (const clienta of plan.clientas) {
    const detalle = clienta.estado === 'ok' ? 'ok' : `dif ${clienta.diferencia}`;
    console.log(`  ${clienta.nombre.padEnd(24, ' ')} ${detalle}`);
  }

  const alertasPorCodigo = new Map();
  for (const alerta of plan.alertas) {
    alertasPorCodigo.set(alerta.codigo, (alertasPorCodigo.get(alerta.codigo) ?? 0) + 1);
  }
  console.log(`Alertas: ${plan.alertas.length}`);
  for (const [codigo, cantidad] of alertasPorCodigo) {
    console.log(`  - ${codigo}: ${cantidad}`);
  }

  console.log(`Errores: ${plan.errores.length}`);
  for (const error of plan.errores.slice(0, MAXIMO_ERRORES_EN_PANTALLA)) {
    console.log(`  - ${error.codigo}: ${error.mensaje}`);
  }
  if (plan.errores.length > MAXIMO_ERRORES_EN_PANTALLA) {
    console.log(`  ... y ${plan.errores.length - MAXIMO_ERRORES_EN_PANTALLA} más en el reporte.`);
  }

  console.log(`Reporte: ${rutaReporte}`);
}

/**
 * Escribe el plan en la base. Idempotente por importKey: lo ya existente se
 * reutiliza. Cada clienta se resuelve por nombreNormalizado a su id; si falta,
 * la corrida se corta sin escribir ese movimiento.
 */
async function escribirALaBase(prisma, plan) {
  const idPorCliente = new Map();
  for (const clienta of plan.clientas) {
    const cliente = await asegurarCliente(
      prisma,
      clienta.nombre,
      clienta.nombreNormalizado,
      clienta.alias,
      null,
    );
    idPorCliente.set(clienta.nombreNormalizado, cliente.id);
  }

  const filas = [
    ...plan.movimientos.map((m) => ({
      clienteNormalizado: m.clienteNormalizado,
      fecha: m.fecha,
      tipo: m.tipo,
      concepto: m.conceptoOriginal || 'Movimiento importado',
      importe: m.importe,
      medioPago: m.medioPago,
      nota: m.nota,
      importKey: m.importKey,
    })),
    ...plan.aperturas.map((a) => ({
      clienteNormalizado: a.clienteNormalizado,
      fecha: a.fecha,
      tipo: 'AJUSTE',
      concepto: a.concepto,
      importe: a.importe,
      medioPago: null,
      nota: a.nota,
      importKey: a.importKey,
    })),
  ];

  let nuevos = 0;
  let reutilizados = 0;
  for (const fila of filas) {
    const clienteId = idPorCliente.get(fila.clienteNormalizado);
    if (!clienteId) {
      throw new Error(`Clienta sin id para "${fila.clienteNormalizado}"; corte sin escribir más filas.`);
    }
    const existente = await prisma.ledgerEntry.findUnique({
      where: { importKey: fila.importKey },
      select: { id: true },
    });
    if (existente) {
      reutilizados++;
      continue;
    }
    await prisma.ledgerEntry.create({
      data: {
        clienteId,
        fecha: new Date(fila.fecha),
        tipo: fila.tipo,
        concepto: fila.concepto,
        importe: fila.importe,
        medioPago: fila.medioPago,
        origen: 'IMPORTACION',
        nota: fila.nota,
        importKey: fila.importKey,
      },
    });
    nuevos++;
  }

  const run = await prisma.importRun.create({
    data: {
      archivo: plan.archivo,
      sha256: plan.sha256,
      estado: 'COMPLETADO',
      filasLeidas: plan.resumen.movimientosLeidos,
      filasImportadas: nuevos + reutilizados,
      ...(plan.errores.length > 0 ? { errores: plan.errores } : {}),
      finalizadoEn: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      accion: 'IMPORTAR',
      entidad: 'ImportRun',
      entidadId: run.id,
      detalle: {
        archivo: plan.archivo,
        sha256: plan.sha256,
        filasLeidas: plan.resumen.movimientosLeidos,
        filasImportadas: nuevos + reutilizados,
        nuevos,
        reutilizados,
      },
    },
  });

  return { nuevos, reutilizados, importRun: run };
}

/* Helper simple: generar un UUID v4 sin dependencias externas. */
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0,
      v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function main() {
  const opciones = leerArgumentos(process.argv.slice(2));

  if (opciones.ayuda) {
    imprimirAyuda();
    return 0;
  }

  // 1. Resolver ruta del archivo
  const rutaArchivo = opciones.archivo
    ? path.resolve(process.cwd(), opciones.archivo)
    : RUTA_ARCHIVO_POR_DEFECTO;

  if (!existsSync(rutaArchivo)) {
    console.error(`No encontré el archivo de entrada: ${rutaRelativa(REPO_ROOT, rutaArchivo)}`);
    return 1;
  }

  // 2. Cargar normalización y leer archivo (ambos modos lo necesitan)
  const normalizarTexto = await cargarNormalizacion();
  const { sha256, libro, hojas } = leerArchivo(rutaArchivo);

  // 3. Verificar fechas de referencia
  const verificacion = verificarFechasDeReferencia(libro);
  if (!verificacion.ok) {
    console.error('Abortado: la conversión de fechas seriales de Excel no coincide con las fechas de referencia.');
    for (const falla of verificacion.fallas) {
      console.error(`  ${falla.hoja}!L${falla.fila}: esperado ${falla.esperado}, obtenido ${falla.obtenido} (serial ${falla.serial ?? 'vacío'})`);
    }
    console.error('Probable bug de época o zona horaria en la conversión de seriales (se espera base 1899-12-30 en UTC).');
    return 1;
  }

  // 4. Ramificación por modo
  if (opciones.modo === 'aplicar') {
    // Modo aplicar: escribir a la base de datos (T-02).
    try {
      const prisma = new PrismaClient({ log: ['error'] });
      await prisma.$connect();

      const plan = construirPlan({ libro, hojas, normalizarTexto });

      const escrito = await escribirALaBase(prisma, { ...plan, archivo: rutaRelativa(REPO_ROOT, rutaArchivo), sha256 });

      console.log('--- Escritura a la base finalizada ---');
      console.log(`ImportRun ID: ${escrito.importRun.id}`);
      console.log(`LedgerEntry nuevos: ${escrito.nuevos}`);
      console.log(`LedgerEntry reutilizados (idempotentes): ${escrito.reutilizados}`);

      await prisma.$disconnect();
      process.exit(0);
    } catch (err) {
      console.error('Error al escribir a la base:', err instanceof Error ? err.message : err);
      try { await new PrismaClient({ log: ['error'] }).$disconnect(); } catch {}
      process.exit(1);
    }
    return 0;
  }

  if (opciones.desconocidos.length > 0) {
    console.error(`Opción no reconocida: ${opciones.desconocidos.join(' ')}. Usá --ayuda.`);
    return 1;
  }

  // 5. Modo dry-run (por defecto)
  const iniciadoEn = new Date();
  const plan = construirPlan({ libro, hojas, normalizarTexto });
  const finalizadoEn = new Date();

  const reporte = {
    archivo: rutaRelativa(REPO_ROOT, rutaArchivo),
    sha256,
    modo: 'dry-run',
    iniciadoEn: iniciadoEn.toISOString(),
    finalizadoEn: finalizadoEn.toISOString(),
    resumen: plan.resumen,
    clientas: plan.clientas,
    movimientos: plan.movimientos,
    aperturas: plan.aperturas,
    alertas: plan.alertas,
    errores: plan.errores,
  };

  const { rutaRelativa: rutaReporte } = escribirReporte({
    repoRoot: REPO_ROOT,
    sha256,
    reporte,
    fecha: finalizadoEn,
  });

  imprimirResumen({ plan, sha256, archivoRelativo: reporte.archivo, rutaReporte });

  return plan.errores.length > 0 ? 1 : 0;
}

main()
  .then((codigo) => {
    process.exitCode = codigo;
  })
  .catch((error) => {
    console.error('No se pudo procesar la planilla:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });