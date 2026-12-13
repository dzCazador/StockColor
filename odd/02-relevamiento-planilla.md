# 02 — Relevamiento de planilla

## Fuente y formato

| Dato | Valor |
|---|---|
| Archivo | `doc/Peluqueras.xls` |
| Formato | BIFF8 (Excel 97-2003) |
| Fecha de corte relevada | 2026-10-15 |
| Hojas totales | 19 |

La planilla es la fuente de verdad histórica hasta que exista una importación verificada. No se modifica ni se borra.

## Estructura de hojas

| Hoja | Tipo | Contenido |
|---|---|---|
| `Valores` | Resumen | Panel izquierdo: movimientos propios del negocio (no de clientas, cols B/E). Panel derecho: resumen de deuda por clienta (G=nombre, H=saldo, I=fecha último movimiento, J=días) |
| `Cintia Saavedra`, `Caro Garces`, `Marian`, `Maru`, `Vani`, `Robert`, `Juli`, `Marisol`, `Eyra`, `Cristina`, `Pedro`, `Paula`, `GabyRocha`, `RoxanaG`, `LucasMercado`, `Sammy` | Clienta (16) | Bloque izquierdo B:J = comprobantes de compra. Bloque derecho L:O = ledger (cuenta corriente) |
| `Lista Precios` | Referencia | Lista de precios de enero 2020. No se importa |
| `Hoja8` | Borrador | Hoja de trabajo vieja (2020). No se importa |

### Bloque de comprobantes (B:J)

Cada bloque empieza con un encabezado del tipo `MARISOL COMPRA 18/7` y sigue con filas de producto:

| Columna | Campo |
|---|---|
| B | Código |
| C | Descripción |
| D | Tipo de producto |
| E | Contenido |
| F | Cantidad |
| G | Valor unitario |
| H | Subtotal |
| I | Descuento |
| J | Total |

### Bloque de ledger (L:O)

| Columna | Campo | Observación |
|---|---|---|
| L | Fecha | Fecha del movimiento |
| M | Concepto | Texto libre (compra, pago, transferencia, ajuste, restructure, etc.) |
| N | Importe | Monto del movimiento (signo según convención de la planilla) |
| O | Saldo acumulado | Saldo corrido en la planilla |

## Datos medidos

Cartera relevada al 2026-10-15. Total: **ARS 1.841.353** en 10 clientas con saldo distinto de cero.

| Clienta | Saldo ARS | Participación | Días sin movimiento | Observación |
|---|---:|---:|---:|---|
| GabyRocha | 482.300 | 26% | — | Incluye 310.000 de reestructuración importada como COMPRA (3L Framesi), solo en ledger |
| Paula | 394.200 | 21% | — | Mayor desvío ledger vs. comprobantes |
| Marian | 229.000 | 12% | — | |
| Maru | 161.200 | 9% | — | |
| RoxanaG | 151.900 | 8% | — | Posible duplicado de nombre con `Roxy` en Valores |
| Vani | 118.600 | 6% | — | |
| Cintia Saavedra | 89.653 | 5% | — | Tiene ajuste "Diferencia Compra" -121.670 |
| Juli | 88.600 | 5% | — | |
| Eyra | 38.400 | 2% | — | |
| Robert | 13.400 | 1% | — | Un salto en saldo corrido |
| Sammy | -1.100 | — | — | Saldo a favor |
| Caro Garces | 0 | 0% | — | Un salto en saldo corrido; saldo en cero |
| Marisol | 0 | 0% | — | |
| Cristina | 0 | 0% | — | |
| Pedro | 0 | 0% | — | |
| LucasMercado | 0 | 0% | — | |

Concentración: top 3 = 60% (GabyRocha, Paula, Marian), top 5 = 77%.

## Inconsistencias detectadas

| # | Hallazgo | Impacto | Tratamiento en v1 |
|---|---|---|---|
| 1 | Ledger y `Valores` cuadran exacto (diferencia 0) en las 16 hojas | El ledger es confiable como fuente contable | Se importa el ledger como fuente de verdad (`05`, `07`) |
| 2 | Comprobantes no cuadran contra el ledger en 10 de 16 hojas; desvío total ARS 827.105 | Los comprobantes no sirven como auditoría contable automática | Se importan como `Receipt` con estado `REVISAR` cuando no concilian; no alteran saldo (`07`) |
| 3 | Paula: ledger 2.544.200 vs. comprobantes 1.237.100 (mayor desvío) | Diferencia histórica grande | Importar ambos; marcar comprobantes `REVISAR`; conciliación manual posterior |
| 4 | Sammy: 2.003.900 en comprobantes vs. 728.700 en ledger, con bloques "Sammy 28/9" duplicados | Comprobantes inflados por duplicación | No deduplicar automáticamente; importar y marcar `REVISAR` |
| 5 | GabyRocha: saldo 482.300 incluye 310.000 "reestructuración (3L Framesi)" que existe solo en el ledger, no en comprobantes | La reestructuración no tiene comprobante | Se importa como movimiento `COMPRA` con concepto "3L Framesi" en el ledger |
| 6 | Cintia Saavedra: ajuste "Diferencia Compra" -121.670; solo balancea si se incluye | Omisión del ajuste cambiaría el saldo | Se importa como movimiento `AJUSTE` con nota descriptiva |
| 7 | Robert y Caro Garces: un salto cada una en el saldo corrido | Posible movimiento faltante o error histórico de suma | Importar el valor del ledger; dejar nota en reporte de importación para revisión |
| 8 | Romy Fuentealba: ARS 75.200 en `Valores` sin hoja de detalle | Deuda no auditable por falta de movimientos | Se crea la clienta igual. Se importa un movimiento de apertura `AJUSTE` por el saldo informado, con concepto "Saldo inicial sin detalle", `origen = IMPORTACION` y nota de revisión. No se inventan compras (ver decisiones-abiertas #6, `05`, `07`) |
| 9 | `Roxy` (saldo 0) y `Roxana Gutierrez` (151.900) aparecen como nombres separados en `Valores` | Posible duplicado de persona | No fusionar automáticamente; se registran según hoja/nombre y se revisa (decisiones-abiertas #5) |
| 10 | Bloques de comprobantes con entradas viejas o duplicadas y fechas poco claras | No sirven para reconstruir historial confiable | No se usan para recalcular saldo; se importan como respaldo con estado `REVISAR` |

## Implicancias para el sistema

- El **ledger (columnas L:O)** es la única fuente para saldos históricos. La importación debe ser ledger-first (`07`).
- Los **comprobantes (B:J)** se importan como detalle de respaldo (`Receipt`/`ReceiptItem`), nunca como fuente de saldo.
- Toda clienta nombrada en `Valores` se crea en el sistema, tenga o no hoja de detalle. Si no tiene hoja, se crea un movimiento de apertura `AJUSTE` (`origen = IMPORTACION`) por el saldo informado y se marca para revisión; nunca se inventan compras.
- La detección de duplicados de clientas es manual asistida por reporte, no automática.
- El saldo se calcula como `SUM(importe)` sobre movimientos; no se persiste saldo corrido (`05`).
- Las anomalías 6, 7 y 8 requieren revisión humana después de importar.

## Datos que no se importan

- `Lista Precios`: lista de precios de enero 2020, solo referencia histórica.
- `Hoja8`: borrador de 2020 sin valor operativo.
- Panel izquierdo de `Valores` (movimientos propios de la titular, cols B/E): fuera del alcance de la cuenta corriente de clientas.
- Fórmulas de Excel: se importan valores resueltos; la lógica de saldo pasa a `05`.





