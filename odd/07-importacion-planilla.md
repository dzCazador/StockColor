# 07 — Importación de planilla

## Objetivo

Cargar una vez los datos históricos de `doc/Peluqueras.xls` en la base PostgreSQL, preservando el ledger como fuente de saldo y los comprobantes como respaldo revisable.

La importación es un procedimiento controlado, no una pantalla de autoservicio en v1.

## Principios

- **Idempotente**: correr el script dos veces no duplica clientas, movimientos ni comprobantes ya importados.
- **Toda clienta tiene ledger**: toda clienta nombrada en `Valores` se crea con cuenta corriente y hoja de compras (aunque vacías). Si no hay hoja, se genera un movimiento de apertura auditado; nunca se fabrican compras.
- **Ledger-first**: los saldos se derivan de movimientos importados desde L:O. Los comprobantes no recalculan saldo.
- **Reporte**: cada corrida genera un reporte JSON con conteos, alertas y discrepancias.
- **Nunca modifica el archivo fuente**: `doc/Peluqueras.xls` se lee en modo solo lectura.
- **Trazable**: cada corrida crea un `ImportRun` con `sha256`, estado y resultado.

## Correcciones verificadas sobre el archivo real (2026-12-14)

Estas correcciones surgen de releer `doc/Peluqueras.xls` completo y tienen precedencia sobre las secciones siguientes:

- **`Valores` es B:E**, no G:J: B nombre, C saldo, D fecha (serial Excel), E días. Filas 1 título, 2 total (`SALDO` = 2.012.153), 4–25 clientas (3, 20 y 22 vacías).
- **20 clientas**, 16 hojas de detalle, 6 alias (`Cintia`↔`Cintia Saavedra`, `Cristina`↔`Cristina Sepulveda`, `Pedro`↔`Pedro ` con espacio final, `Gaby Rocha`↔`GabyRocha`, `Roxana Gutierrez`↔`RoxanaG`, `Lucas Mercado`↔`LucasMercado`).
- **505 movimientos**; `SUM(N)` == saldo de `Valores` en **16/16 hojas, diferencia 0**. El saldo corrido `O` es correcto en los 505 (sin saltos); hay intermedios negativos válidos que no son discontinuidades.
- **Fechas y montos son numéricos**: `L` es serial DATE (rango 2020-05-25 → 2026-12-11) y `N` es float (formato de celda ARS con negativos entre paréntesis, pero el valor guardado es un número con signo real).
- **La fila de etiquetas** (`Fecha`/`Importe`/`Saldo`) está en fila 1, 2 o 3 según la hoja: se saltea por contenido, nunca por posición.
- **El orden del archivo no es cronológico** en 5 hojas (Cintia tiene dos inversiones que cruzan meses). Persistir la fecha real; no depender del orden para idempotencia.
- **Clasificación con precedencia por concepto** (el signo solo desempata): `restruct`→`COMPRA`; `diferencia`/`dif compra`→`AJUSTE`; `saldo anterior`/`saldo compra`→`AJUSTE` (saldo arrastrado); `pago`/`transf`/`efectiv`/`entrega`/`mp`/`mercado`/`bbva`/`frances`/`prov`→`PAGO`; `compra`→`COMPRA` **aunque el importe sea negativo** (`Robert!31 -10.000`, `Pedro!18 -10.800`); sin coincidencia, signo.
- **Comprobantes (B:J) fuera de v1**: la importación cargada implementa solo clientas y ledger. `Receipt`/`ReceiptItem` y la conciliación quedan para una feature posterior.
- **Clienta sin hoja**: un único `AJUSTE` de apertura por el saldo de `Valores`, con fecha de `Valores` y nota de revisión. No se simulan compras, pagos ni fechas.
- **Idempotencia**: columna `LedgerEntry.importKey` única; clave `planilla:<clienteNormalizado>:<fecha>:<tipo>:<importe>:<ocurrencia>` y `planilla-apertura:<clienteNormalizado>`.

## Herramienta

| Componente | Elección |
|---|---|
| Script | `backend/scripts/importar-planilla.mjs` (Node.js ESM) |
| Lectura XLS | `xlsx` (SheetJS) |
| Escritura DB | Prisma Client |
| Entrada | Ruta del archivo (`doc/Peluqueras.xls` por defecto) |
| Salida | `import-reports/<timestamp>-<sha256>.json` |

El script se ejecuta desde la máquina de desarrollo con variables de entorno válidas.

## Pasos

1. **Precondiciones**: `DATABASE_URL` configurada; migraciones aplicadas; backup previo de la base si ya tiene datos.
2. **Hash**: calcular SHA-256 del archivo fuente.
3. **ImportRun**: crear registro `EN_CURSO` con archivo, sha256, `iniciadoEn`.
4. **Lectura**: abrir workbook y enumerar hojas.
5. **Clientas desde Valores**: leer el resumen (**B/C/D/E**: nombre, saldo, fecha de último movimiento, días) y crear o reutilizar `Client` por `nombreNormalizado` para toda clienta nombrada.
6. **Hojas de detalle**: por cada hoja de clienta (excluyendo `Valores`, `Lista Precios`, `Hoja8`) importar ledger (L:O) y comprobantes (B:J).
7. **Apertura sin detalle**: si la clienta no tiene hoja, crear `LedgerEntry` `AJUSTE` por el saldo informado en `Valores` con concepto `"Saldo inicial sin detalle"`, `origen = IMPORTACION`, nota de trazabilidad y marca de revisión.
8. **Diferencia de saldo**: si la hoja existe pero `SUM(ledger importado)` difiere del saldo de `Valores`, crear `LedgerEntry` `AJUSTE` por el delta con concepto `"Ajuste de diferencia de importación"` y nota de revisión.
9. **Comprobantes (B:J)**: detectar bloques por encabezado de compra; crear `Receipt` y `ReceiptItem` cuando existan.
10. **Discrepancias**: comparar total de comprobantes importados vs. suma de movimientos de tipo `COMPRA` y marcar `REVISAR` cuando corresponda.
11. **Reporte**: escribir JSON en `import-reports/`.
12. **Cierre**: actualizar `ImportRun` a `COMPLETADO` o `FALLIDO` con conteos y errores.

## Mapeo hojas → Client

| Hoja | `nombre` | `nombreNormalizado` | `alias` sugerido | Nota |
|---|---|---|---|---|
| `Cintia Saavedra` | Cintia Saavedra | `cintia saavedra` | — | |
| `Caro Garces` | Caro Garces | `caro garces` | — | |
| `Marian` | Marian | `marian` | — | |
| `Maru` | Maru | `maru` | — | |
| `Vani` | Vani | `vani` | — | |
| `Robert` | Robert | `robert` | — | |
| `Juli` | Juli | `juli` | — | |
| `Marisol` | Marisol | `marisol` | — | |
| `Eyra` | Eyra | `eyra` | — | |
| `Cristina` | Cristina | `cristina` | — | |
| `Pedro` | Pedro | `pedro` | — | |
| `Paula` | Paula | `paula` | — | |
| `GabyRocha` | Gaby Rocha | `gaby rocha` | `GabyRocha` | Normalizar nombre visible |
| `RoxanaG` | Roxana Gutierrez | `roxana gutierrez` | `RoxanaG` | Revisar duplicado con `Roxy` de Valores (decisiones-abiertas #5) |
| `LucasMercado` | Lucas Mercado | `lucas mercado` | `LucasMercado` | |
| `Sammy` | Sammy | `sammy` | — | |
| (sin hoja, en Valores) `Romy Fuentealba` | Romy Fuentealba | `romy fuentealba` | — | Se crea con `AJUSTE` de apertura por saldo de Valores; sin comprobantes |

Toda clienta nombrada en `Valores` se crea aunque no tenga hoja. `Roxy` y `RoxanaG` confirmadas como personas distintas (2026-12-14): se mantienen separadas (decisión #5).

## Mapeo columnas ledger (L:O)

| Columna XLS | Campo destino | Regla |
|---|---|---|
| L | `LedgerEntry.fecha` | Parsear fecha Excel/date string; rechazar si no es fecha válida |
| M | `LedgerEntry.concepto` | Texto recortado; si vacío usar `"Movimiento importado"` |
| N | `LedgerEntry.importe` | Decimal(12,2), signo preservado según planilla |
| O | (referencia) | Se usa para control de importación/reporte, no se persiste como saldo |

### Inferencia de tipo

> **Reemplazada** por la precedencia por concepto de «Correcciones verificadas sobre el archivo real»: el concepto manda y el signo solo desempata. Esta tabla queda como referencia histórica.

| Condición sobre concepto / importe | `tipo` |
|---|---|
| Contiene `restruct` (case-insensitive) | `COMPRA` | Se preserva el concepto original; la nota debe indicar "reestructuración" |
| Contiene `ajuste` o `diferencia` (case-insensitive) | `AJUSTE` |
| Importe negativo o concepto indica pago/transferencia/efectivo/mercado pago | `PAGO` |
| Importe positivo y no matchea reglas anteriores | `COMPRA` |

La inferencia se registra en el reporte. Casos ambiguos quedan con `tipo` inferido y alerta para revisión manual.

### Inferencia de medio de pago

Solo cuando `tipo = PAGO`:

| Patrón en concepto | `medioPago` |
|---|---|
| `transf` | `TRANSFERENCIA` |
| `mercado` / `mp` | `MERCADO_PAGO` |
| `tarjeta` | `TARJETA` |
| `efectivo` | `EFECTIVO` |
| otro/no detectable | `OTRO` |

## Mapeo columnas comprobantes (B:J)

| Columna XLS | Campo destino | Regla |
|---|---|---|
| Encabezado de bloque | `Receipt.descripcion` / `Receipt.fecha` | Parsear nombre + fecha del encabezado (ej. "MARISOL COMPRA 18/7") |
| B | `ReceiptItem.codigo` | Texto opcional |
| C | `ReceiptItem.descripcion` | Obligatorio; fila sin descripción no es ítem |
| D | `ReceiptItem.tipoProducto` | Opcional |
| E | `ReceiptItem.contenido` | Opcional |
| F | `ReceiptItem.cantidad` | Decimal(10,2), default 0 si vacío |
| G | `ReceiptItem.valorUnitario` | Decimal(12,2) |
| H | `ReceiptItem.subtotal` | Decimal(12,2) |
| I | `ReceiptItem.descuento` | Decimal(12,2), default 0 |
| J | `ReceiptItem.total` | Decimal(12,2) |

`Receipt.total` se calcula como suma de `ReceiptItem.total` del bloque. `Receipt.estado` = `IMPORTADO` por defecto; pasa a `REVISAR` si se detecta discrepancia.

## Normalización

- Nombres: recortar espacios, colapsar espacios internos, conservar casing visible en `nombre`; `nombreNormalizado` en minúsculas sin tildes.
- Fechas: aceptar serial Excel, `dd/mm/yyyy`, `dd/mm/yy`, y fechas parciales del encabezado (`18/7`) usando año inferido por contexto de la hoja; si el año no es confiable, registrar alerta.
- Importes: parsear coma/punto decimal, quitar símbolos de moneda, redondear half-up a 2 decimales.
- Filas vacías: se ignoran.
- Encabezados repetidos dentro de una hoja: se importan como bloques separados pero se marcan como alerta de posible duplicado.

## Manejo de discrepancias

| Caso | Acción |
|---|---|
| Total comprobantes != total compras ledger | `Receipt` afectados quedan `REVISAR`; se agrega alerta en reporte con diferencia |
| Fila ledger sin fecha | No se importa; error en reporte |
| Fila ledger sin importe | No se importa; error en reporte |
| Ítem de comprobante sin descripción ni montos | Se ignora |
| Bloque de comprobante sin fecha parseable | Se importa con fecha nula rechazada: el bloque va a errores del reporte y no se crea `Receipt` incompleto |
| Clienta duplicada por nombre normalizado | Reutilizar `Client` existente |
| Corrida repetida con mismo `sha256` y `COMPLETADO` | No reimportar; devolver reporte existente/estado ya importado |
| Salto en saldo corrido de la planilla (Robert, Caro Garces) | Importar movimientos existentes; registrar alerta, no inventar movimiento |
| Clienta en `Valores` sin hoja de detalle | Crear clienta y `LedgerEntry` `AJUSTE` de apertura por saldo informado (`origen=IMPORTACION`, nota, revisión) |
| Saldo de `Valores` != `SUM(ledger importado)` | Crear `LedgerEntry` `AJUSTE` por delta (`Ajuste de diferencia de importación`) y marcar revisión |

## Formato del reporte JSON

Ruta: `import-reports/<YYYYMMDD-HHmmss>-<sha256>.json`

```json
{
  "archivo": "doc/Peluqueras.xls",
  "sha256": "<hex>",
  "iniciadoEn": "2026-12-12T15:00:00.000Z",
  "finalizadoEn": "2026-12-12T15:00:05.000Z",
  "estado": "COMPLETADO",
  "resumen": {
    "hojasLeidas": 19,
    "clientasCreadas": 0,
    "clientasReutilizadas": 0,
    "movimientosLeidos": 0,
    "movimientosImportados": 0,
    "movimientosApertura": 0,
    "comprobantesLeidos": 0,
    "comprobantesImportados": 0,
    "itemsImportados": 0,
    "alertas": 0,
    "errores": 0
  },
  "movimientosApertura": [
    {
      "clienta": "Romy Fuentealba",
      "saldoInformado": 75200.00,
      "movimientoCreado": true,
      "tipo": "AJUSTE",
      "concepto": "Saldo inicial sin detalle",
      "revisado": false
    }
  ],
  "clientas": [],
  "alertas": [],
  "errores": []
}
```

Los conteos reales se completan en la ejecución. El reporte no incluye secretos.

## Revisión posterior

Después de importar:

1. Comparar saldo calculado por clienta en app vs. columna H de `Valores`.
2. Revisar clientas con estado `REVISAR` en comprobantes (prioridad: Paula, Sammy, GabyRocha).
3. Revisar movimientos de apertura (`Saldo inicial sin detalle` / `Ajuste de diferencia de importación`) y confirmar con la titular.
4. ~~Confirmar si `Roxy` y `RoxanaG` son la misma persona (decisiones-abiertas #5).~~ Resuelto 2026-12-14: son personas distintas.
5. Revisar movimientos inferidos como `AJUSTE`/`COMPRA` por palabra clave.

## Errores y reanudación

- Si falla una hoja, el script registra el error y continúa con las demás (modo tolerante), marcando `ImportRun` como `FALLIDO` si hubo errores bloqueantes.
- La reanudación segura se basa en idempotencia: se vuelve a ejecutar y solo se insertan registros no existentes.
- La clave de idempotencia de movimientos importados se define en implementación (hash estable por clienta+fecha+concepto+importe+origen+índice de fila), y se documenta en el código del script.
- No se borran datos previamente importados de forma automática.

## Estimación

| Ítem | Estimación |
|---|---:|
| Script de lectura XLS y normalización | 4-6 h |
| Mapeo ledger + idempotencia | 3-4 h |
| Mapeo comprobantes + alertas | 3-4 h |
| Reporte JSON y revisión manual guiada | 2 h |
| **Total** | **12-16 h** |
