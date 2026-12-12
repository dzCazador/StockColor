# 11 — Reportes y operación

## Listado de saldos

La pantalla principal de operación es el listado de clientas (`/clientas`) con saldo calculado.

| Campo | Origen | Uso |
|---|---|---|
| Nombre / alias | `Client` | Identificación rápida |
| Saldo | `SUM(LedgerEntry.importe)` | Cuánto debe o a favor |
| Último movimiento | `MAX(LedgerEntry.fecha)` | Actividad reciente |
| Días sin movimiento | Fecha actual - último movimiento | Priorización de cobro |
| Estado | `Client.activo` | Mostrar activas/inactivas |

Reglas:
- Por defecto se muestran clientas activas.
- El saldo se calcula en backend; el frontend no recalcula totales contables.
- Saldos negativos se muestran como "saldo a favor".

## Filtros y búsqueda

Filtros disponibles en v1:

| Filtro | Tipo | Comportamiento |
|---|---|---|
| `q` | Texto | Busca por nombre y alias normalizados (coincidencia parcial) |
| `activo` | Booleano | Activas / inactivas / todas |
| `conSaldo` | Booleano | Solo clientas con saldo distinto de 0 |
| `saldoAFavor` | Booleano | Solo saldo < 0 (opcional, útil) |
| `orden` | Enum | Por saldo desc, días sin movimiento desc, nombre asc |

Comportamiento:
- Búsqueda sin tildes y sin distinguir mayúsculas.
- Sin filtros obligatorios.
- Paginación con `limit/offset`.

## Aging (días sin movimiento)

El aging es operativo, no contable.

Rangos sugeridos para UI:

| Rango | Etiqueta | Uso |
|---|---|---|
| 0-30 días | Reciente | Sin alerta |
| 31-60 días | A seguir | Revisar |
| 61-90 días | Atraso moderado | Priorizar contacto |
| 91+ días | Atraso alto | Prioridad alta |
| Sin movimientos | Sin movimientos | Revisar carga inicial |

Se calcula con la fecha contable del último movimiento. No genera notificaciones automáticas en v1.

## Export CSV

La exportación v1 es CSV (sin PDF, sin impresión).

### Export de saldos

Columnas:

```text
nombre,alias,telefono,activo,saldo,ultimo_movimiento,dias_sin_movimiento
```

- Codificación UTF-8 con BOM para compatibilidad con Excel.
- Separador coma (o punto y coma configurable en implementación; default coma).
- Importes con punto decimal en archivo y/o formato consistente documentado en la implementación.
- Nombre de archivo sugerido: `saldos-clientas-YYYY-MM-DD.csv`.

### Export de movimientos (opcional posterior)

Columnas:

```text
clienta,fecha,tipo,concepto,importe,medio_pago,origen,nota
```

Pendiente de priorización funcional (no bloquea scaffold).

## Cierre mensual

No hay cierre contable rígido en v1. Operación recomendada:

1. Exportar CSV de saldos al último día del mes.
2. Revisar clientas con saldo alto y con más de 60 días sin movimiento.
3. Verificar que no haya movimientos cargados con fecha equivocada.
4. Confirmar que las anulaciones del mes tengan contraasiento y nota.
5. Guardar el CSV en respaldo local fuera del repo.

## Conciliación de comprobantes

Los comprobantes no afectan el saldo. La conciliación es manual.

Flujo:
1. Filtrar comprobantes en estado `REVISAR`.
2. Comparar `Receipt.total` con el movimiento relacionado (si existe) o con el contexto importado.
3. Si coincide: cambiar estado a `CONCILIADO`.
4. Si no coincide: dejar en `REVISAR` y registrar nota/auditoría.
5. Si el comprobante es duplicado histórico: mantener trazabilidad, no borrar físicamente.

Prioridad inicial (según relevamiento): Paula, Sammy, GabyRocha, Cintia, Robert, Caro Garces.

## Reposición y pedidos

Reporte operativo para comprar faltantes.

- Fuente: `ProductVariant.stockActual` y `ProductVariant.stockDeseado`.
- Faltante: `max(0, stockDeseado - stockActual)`.
- Agrupación: por marca y categoría de producto.
- Filtros: marca, categoría, solo activos.
- Export CSV sugerido: `reposicion-YYYY-MM-DD.csv`.

Columnas CSV:

```text
marca,categoria,producto,variante,stock_actual,stock_deseado,faltante
```

Uso recomendado antes de comprar:
1. Revisar variantes con faltante > 0.
2. Ajustar `stockDeseado` si cambió la necesidad.
3. Exportar CSV.
4. Al recibir mercadería, registrar `ENTRADA` por variante.

## Recordatorios

Fuera de alcance en v1.

No se implementan:
- Recordatorios por WhatsApp.
- Envío de estado de cuenta por email.
- Mensajes automáticos por saldo o aging.

Posible fase posterior: generar texto de estado de cuenta copiable, sin envío automático (ver decisiones-abiertas #11).

## Preguntas frecuentes de uso

### ¿Por qué el saldo no coincide con un comprobante?

Porque el saldo sale del ledger (`SUM` de movimientos), no de los comprobantes. Los comprobantes pueden estar incompletos o duplicados en la planilla histórica.

### ¿Cómo corrijo un movimiento mal cargado?

No se borra. Se anula con contraasiento y luego se carga el movimiento correcto.

### ¿Qué significa saldo negativo?

Saldo a favor de la clienta.

### ¿Puedo cargar un pago parcial?

Sí. El pago resta del saldo y queda el remanente.

### ¿Qué pasa si importo la planilla dos veces?

El script es idempotente: no debe duplicar datos. La corrida queda registrada en `ImportRun` y reporte.

### ¿Puedo usar la app desde el celular?

Sí. La UI es responsive, aunque la prioridad de diseño es uso simple de mostrador/escritorio.


