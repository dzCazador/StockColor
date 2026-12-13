# 05 — Cuenta corriente

## Regla de signo

El ledger (`LedgerEntry`) es la fuente de verdad. El importe se guarda con signo:

| Tipo | Signo del importe | Efecto en saldo | Ejemplo |
|---|---:|---|---|
| `COMPRA` | Positivo (+) | Aumenta la deuda | Compra por ARS 25.000 => `+25000.00` |
| `AJUSTE` | Positivo (+) o negativo (-) | Corrige en cualquier sentido | Diferencia a favor del local => `+`; diferencia a favor de la clienta => `-` |
| `PAGO` | Negativo (-) | Disminuye la deuda | Pago por ARS 50.000 => `-50000.00` |

Regla de entrada: la UI ofrece el monto en valor absoluto y el tipo define el signo, salvo `AJUSTE`, donde la usuaria elige explícitamente si suma o resta. Los tipos `COMPRA` y `AJUSTE` pueden llevar concepto/nota para describir la operación (ej. reestructuración).

## Tipos de movimiento

| Tipo | Cuándo usar | Medio de pago | Nota |
|---|---|---|---|
| `COMPRA` | La clienta se lleva productos/servicios y queda debiendo. También se usa para reestructuración de deuda con concepto/nota. | No aplica (nulo) | Concepto describe la compra (ej. "3L Framesi") |
| `PAGO` | La clienta paga total o parcialmente | Obligatorio en UI (`EFECTIVO`, `TRANSFERENCIA`, `MERCADO_PAGO`, `TARJETA`, `OTRO`) | Puede ser parcial |
| `AJUSTE` | Corrección por diferencia, error de carga histórico, regularización o saldo de apertura sin detalle | Opcional | Nota obligatoria en UI |

## Cálculo de saldo

```text
saldo = SUM(importe) de todos los LedgerEntry de la clienta
```

- No se guarda saldo corrido en la base.
- No se recalcula con comprobantes.
- La UI puede mostrar saldo acumulado por fila como cálculo de presentación, pero el valor autoritativo es la suma.
- Redondeo: half-up a 2 decimales en cada importe almacenado y en totales mostrados.

## Saldo a favor

Cuando `saldo < 0`, la clienta tiene saldo a favor.

- Se muestra con convención visual definida en UI (el color no cambia el signo).
- Texto esperado: "Saldo a favor: ARS 1.100,00" (ejemplo).
- Un pago mayor a la deuda vigente deja saldo negativo.

## Días sin movimiento

`días sin movimiento = fecha actual (zona local de operación) - fecha del último LedgerEntry`.

- Si no hay movimientos, se muestra "Sin movimientos".
- Se usa la fecha contable (`fecha`), no `creadoEn`.
- Sirve para aging operativo (`11`), no para cálculo contable.

## Fecha y redondeo

- `fecha` es date-only (sin hora). No se convierte por zona horaria en la lógica contable.
- Moneda fija: ARS.
- Importe: `Decimal(12,2)`.
- Redondeo: half-up a 2 decimales. Ej.: 10,005 => 10,01.
- No se manejan múltiples monedas en v1.

## Anulación

No existe borrado físico de movimientos.

Para anular un movimiento:

1. La usuaria selecciona el movimiento original.
2. El sistema crea un nuevo `LedgerEntry` de tipo `AJUSTE` con importe inverso (`-importeOriginal`).
3. El nuevo movimiento lleva `nota` que referencia el movimiento original y el motivo.
4. Se registra `AuditLog` con acción `MODIFICAR` o `ELIMINAR` lógica de negocio (según implementación, preferir `ELIMINAR` para la intención de anulación) sobre la entidad `LedgerEntry`.
5. Ambos movimientos quedan visibles en el historial.

Ejemplo: anular una compra de `+25000.00` genera un ajuste de `-25000.00`.

Si el movimiento original ya fue anulado, la UI bloquea una segunda anulación.

## Ajustes y reestructuración de deuda

### Ajuste

Usar cuando hay error de carga, diferencia detectada, regularización confirmada o saldo de apertura sin detalle.

- Permite importe positivo o negativo.
- Requiere nota.
- No reemplaza al movimiento original: lo corrige.

### Reestructuración de deuda

Una reestructuración de deuda no es un tipo de movimiento propio: se registra como `COMPRA` con un concepto/nota que describe el acuerdo (caso real: GabyRocha, 3L Framesi, ARS 310.000).

- Se carga como movimiento `COMPRA` (importe positivo).
- Se debe incluir un concepto/nota con los detalles del acuerdo de reestructuración.
- No implica comprobante importado necesariamente.
- El saldo aumenta con la compra, tal como cualquier otro movimiento `COMPRA`.

## Saldo de apertura sin detalle

Invariante: toda clienta tiene cuenta corriente y hoja de compras, aunque estén vacías.

Cuando una clienta existe en `Valores` pero no tiene hoja de detalle (o el ledger importado no coincide con el saldo informado):

1. Se crea la `Client`.
2. Se crea un `LedgerEntry` de apertura:
   - `tipo`: `AJUSTE`
   - `concepto`: `"Saldo inicial sin detalle"` (o `"Ajuste de diferencia de importación"` para deltas)
   - `importe`: saldo informado en `Valores`, o delta `saldoValores - saldoLedgerImportado`
   - `origen`: `IMPORTACION`
   - `nota`: explica la fuente (`Valores`, fecha de corte) y que no hay detalle/comprobantes
3. El movimiento queda visible en el historial y se marca para revisión en el reporte de importación.
4. No se crean `Receipt` ni `ReceiptItem` inventados. La hoja de compras queda vacía hasta que se cargue información real.
5. Si más adelante aparece el detalle, se registran movimientos/comprobantes reales y este ajuste se regulariza con un contraasiento o ajuste compensatorio, siempre auditado.

## Relación comprobante ↔ ledger

- Un `Receipt` puede existir sin `LedgerEntry` vinculado.
- Un `LedgerEntry` puede tener `comprobanteId` opcional (único).
- La importación no concilia automáticamente.
- Si el total del comprobante difiere del movimiento relacionado o del contexto de la hoja, el comprobante queda con estado `REVISAR`.
- El saldo nunca se calcula desde `Receipt`/`ReceiptItem`.

## Pagos parciales

Los pagos son movimientos normales con importe negativo. No hay entidad "factura pendiente" en v1.

Ejemplo:
- Compra: `+100000.00`
- Pago parcial: `-40000.00`
- Saldo: `+60000.00`

## Casos reales

| Caso | Dato real | Cómo se representa |
|---|---|---|
| Cintia Saavedra | Ajuste "Diferencia Compra" -121.670 necesario para cuadrar | `LedgerEntry` tipo `AJUSTE`, importe `-121670.00`, nota con referencia al ajuste histórico |
| Sammy | Saldo final -1.100 | `SUM(importe) = -1100.00`; se muestra como saldo a favor |
| GabyRocha | 310.000 de reestructuración (3L Framesi) solo en ledger | `LedgerEntry` tipo `COMPRA`, importe `+310000.00`, concepto "3L Framesi" |
| Romy Fuentealba | 75.200 en Valores sin hoja de detalle | Se crea la clienta y un `LedgerEntry` `AJUSTE` `+75200.00`, concepto "Saldo inicial sin detalle", origen `IMPORTACION`, nota con referencia a Valores y marcado para revisión; sin comprobantes inventados |

## Casos de prueba

Checklist mínimo de lógica contable (detallado en `13-verificacion-y-criterios.md`):

1. Compra de 10.000 => saldo 10.000.
2. Pago de 4.000 sobre deuda de 10.000 => saldo 6.000.
3. Pago de 12.000 sobre deuda de 10.000 => saldo -2.000 (saldo a favor).
4. Ajuste negativo de 1.000 sobre saldo 6.000 => saldo 5.000.
5. Ajuste positivo de 500 sobre saldo 5.000 => saldo 5.500.
6. Anulación de compra de 5.500 => contraasiento -5.500, saldo 0, ambos visibles.
7. Compra 310.000 (reestructuración) => saldo aumenta en 310.000.
8. Clienta sin movimientos => saldo 0 y estado "Sin movimientos".
9. Dos pagos parciales (3.000 y 2.000) sobre compra de 10.000 => saldo 5.000.
10. Importe con decimales (10.005) => se guarda como 10.01 (half-up).
11. Clienta en Valores sin hoja => se crea clienta + `AJUSTE` de apertura por saldo informado, sin comprobantes.
12. Ledger importado no coincide con Valores => se crea `AJUSTE` de diferencia por el delta y queda marcado para revisión.
