# 04 — Modelo de datos

## Principio: ledger-first

La cuenta corriente es la fuente de verdad. El saldo de una clienta se calcula como `SUM(importe)` sobre la tabla de movimientos (`LedgerEntry`). No se guarda saldo corrido ni saldo materializado en `Client`.

Toda clienta tiene cuenta corriente y hoja de compras, aunque estén vacías: `Client` 1:N `LedgerEntry` y `Client` 1:N `Receipt` pueden no tener filas, pero la UI siempre muestra ambas secciones. Cuando la importación no encuentra hoja de detalle, crea un `LedgerEntry` de apertura (`tipo = AJUSTE`, `origen = IMPORTACION`, concepto "Saldo inicial sin detalle") con nota de revisión; nunca crea compras ficticias.

Los comprobantes (`Receipt` / `ReceiptItem`) son detalle de respaldo importado o cargado manualmente. No modifican el saldo ni se concilian automáticamente contra el ledger en v1.

## Entidades

Nombres de modelos y campos en inglés (código). Valores de dominio visibles en español cuando corresponde. Todas las tablas llevan `id` (UUID). Las fechas contables usan tipo fecha (sin hora) cuando el negocio lo requiere; las marcas de auditoría usan timestamp.

### Client

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `nombre` | texto | Obligatorio, 2 a 120 caracteres |
| `nombreNormalizado` | texto | Derivado del nombre (minúsculas, sin tildes, espacios colapsados). Único |
| `alias` | texto | Opcional. Nombre alternativo conocido en la planilla |
| `telefono` | texto | Opcional |
| `activo` | booleano | Default `true`. Baja lógica |
| `creadoEn` | timestamp | Obligatorio |
| `actualizadoEn` | timestamp | Obligatorio |

Propósito: representa a la clienta dueña de la cuenta corriente. Siempre tiene historial de movimientos y hoja de compras a nivel de dominio (pueden estar vacíos).

### LedgerEntry

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `clienteId` | FK `Client` | Obligatorio |
| `fecha` | date | Obligatoria. Fecha contable del movimiento |
| `tipo` | enum `LedgerEntryType` | Obligatorio |
| `concepto` | texto | Obligatorio, 2 a 200 caracteres |
| `importe` | Decimal(12,2) | Obligatorio. Signo según tipo (`05`) |
| `medioPago` | enum `PaymentMethod` | Opcional. Relevante en pagos; nulo en compras/ajustes según corresponda |
| `comprobanteId` | FK `Receipt`, opcional | Único cuando se informa. Vincula un movimiento con un comprobante |
| `anulacionDeId` | String, opcional, único, FK a `LedgerEntry.id` | Puntero al movimiento original que esta anulación contraria (relación de auto-referencia) |
| `nota` | texto | Opcional, hasta 1000 caracteres |
| `origen` | enum `OrigenMovimiento` | Obligatorio. Default `MANUAL` |
| `creadoPorId` | FK `User` | Obligatorio |
| `creadoEn` | timestamp | Obligatorio |

Propósito: movimiento de cuenta corriente. Es la unidad contable que compone el saldo. Los movimientos de apertura importados usan `tipo = AJUSTE` y `origen = IMPORTACION`.

### Receipt

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `clienteId` | FK `Client` | Obligatorio |
| `fecha` | date | Obligatoria |
| `numero` | texto | Opcional. Identificador visible del comprobante si existe |
| `descripcion` | texto | Opcional, hasta 300 caracteres |
| `total` | Decimal(12,2) | Obligatorio, >= 0 |
| `estado` | enum `ReceiptStatus` | Obligatorio. Default `IMPORTADO` en importación |
| `origenArchivo` | texto | Opcional. Nombre de archivo/hoja de origen en importación |
| `creadoEn` | timestamp | Obligatorio |

Propósito: cabecera de comprobante importado o cargado como respaldo.

### ReceiptItem

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `comprobanteId` | FK `Receipt` | Obligatorio |
| `orden` | entero | Obligatorio, >= 0 |
| `codigo` | texto | Opcional |
| `descripcion` | texto | Obligatorio |
| `tipoProducto` | texto | Opcional |
| `contenido` | texto | Opcional |
| `cantidad` | Decimal(10,2) | Obligatorio, >= 0 |
| `valorUnitario` | Decimal(12,2) | Obligatorio, >= 0 |
| `subtotal` | Decimal(12,2) | Obligatorio, >= 0 |
| `descuento` | Decimal(12,2) | Obligatorio, default 0, >= 0 |
| `total` | Decimal(12,2) | Obligatorio, >= 0 |
| `varianteId` | FK `ProductVariant`, opcional | Si se informa, la venta descuenta stock de esa variante |

Propósito: línea de producto/servicio dentro de un comprobante. El vínculo con stock es opcional para no bloquear cargas históricas.

### Product

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `nombre` | texto | Obligatorio, 2 a 120 caracteres |
| `marca` | texto | Opcional (ej. `Framesi`) |
| `categoria` | enum `ProductCategory` | Obligatorio |
| `activo` | booleano | Default `true` |
| `creadoEn` | timestamp | Obligatorio |
| `actualizadoEn` | timestamp | Obligatorio |

Propósito: producto genérico de stock (tintura, oxidante, tratamiento, accesorio, etc.).

### ProductVariant

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `productoId` | FK `Product` | Obligatorio |
| `sku` | texto | Opcional, único cuando se informa |
| `color` | texto | Opcional. Usado en tinturas (ej. `7.34`) |
| `volumen` | entero | Opcional. Usado en oxidantes (ej. `20`) |
| `stockActual` | Decimal(12,2) | Obligatorio, default 0, >= 0 |
| `stockDeseado` | Decimal(12,2) | Obligatorio, default 0, >= 0 |
| `activo` | booleano | Default `true` |
| `creadoEn` | timestamp | Obligatorio |
| `actualizadoEn` | timestamp | Obligatorio |

Propósito: variante concreta de stock. Un producto simple usa una sola variante sin color/volumen. Tinturas: una variante por color. Oxidantes: una variante por volumen.

Regla de unicidad: única por (`productoId`, `color`, `volumen`). En PostgreSQL se implementa con índice único que trate NULL como valor equivalente (`NULLS NOT DISTINCT`) para evitar duplicados de la variante simple.

### StockMovement

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `varianteId` | FK `ProductVariant` | Obligatorio |
| `tipo` | enum `StockMovementType` | Obligatorio |
| `cantidad` | Decimal(12,2) | Obligatorio. Firmada: entrada/ajuste positivo suma, salida resta |
| `motivo` | enum `StockMovementReason` | Obligatorio |
| `comprobanteId` | FK `Receipt`, opcional | Referencia la venta/comprobante que originó la salida |
| `nota` | texto | Opcional, hasta 1000 caracteres |
| `creadoPorId` | FK `User` | Obligatorio |
| `creadoEn` | timestamp | Obligatorio |

Propósito: movimiento auditable de stock. `stockActual` de la variante es materializado y debe ser igual a `SUM(StockMovement.cantidad)` para la variante.

Regla transaccional: al crear un movimiento se inserta `StockMovement` y se actualiza `ProductVariant.stockActual` en la misma transacción. Si la operación deja `stockActual < 0`, se rechaza con `STOCK_INSUFICIENTE`.

Consulta de conciliación:

```sql
SELECT v.id, v.stockActual, COALESCE(SUM(m.cantidad), 0) AS saldo
FROM "ProductVariant" v
LEFT JOIN "StockMovement" m ON m."varianteId" = v.id
GROUP BY v.id, v.stockActual
HAVING v.stockActual <> COALESCE(SUM(m.cantidad), 0);
```

### User

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `usuario` | texto | Obligatorio, único, minúsculas, sin espacios |
| `claveHash` | texto | Obligatorio. argon2id. Nunca se devuelve por la API |
| `rol` | enum `UserRole` | Obligatorio |
| `activo` | booleano | Default `true` |
| `ultimoLoginAt` | timestamp | Opcional |
| `creadoEn` | timestamp | Obligatorio |

Propósito: cuenta de acceso al sistema.

### AuditLog

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `usuarioId` | FK `User` | Opcional (acciones de sistema o importación pueden no tener usuario interactivo) |
| `accion` | enum `AuditAction` | Obligatorio |
| `entidad` | texto | Obligatorio. Ej.: `Client`, `LedgerEntry`, `Receipt`, `User`, `ImportRun`, `Product`, `ProductVariant`, `StockMovement` |
| `entidadId` | texto | Opcional |
| `detalle` | JSON | Opcional. Solo campos relevantes; sin secretos ni tokens |
| `creadoEn` | timestamp | Obligatorio |

Propósito: trazabilidad de operaciones sensibles.

### ImportRun

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | UUID | PK |
| `archivo` | texto | Obligatorio. Ruta/nombre del archivo origen |
| `sha256` | texto (64) | Obligatorio. Hash del archivo importado |
| `estado` | enum `ImportStatus` | Obligatorio |
| `filasLeidas` | entero | Obligatorio, default 0 |
| `filasImportadas` | entero | Obligatorio, default 0 |
| `errores` | JSON | Opcional. Resumen estructurado de errores/alertas |
| `iniciadoEn` | timestamp | Obligatorio |
| `finalizadoEn` | timestamp | Opcional |

Propósito: registrar cada ejecución de importación para idempotencia y diagnóstico.

## Enums

| Enum | Valores | Uso |
|---|---|---|
| `LedgerEntryType` | `COMPRA`, `PAGO`, `AJUSTE` | Tipo contable del movimiento |
| `PaymentMethod` | `EFECTIVO`, `TRANSFERENCIA`, `MERCADO_PAGO`, `TARJETA`, `OTRO` | Medio de pago (principalmente en pagos) |
| `OrigenMovimiento` | `MANUAL`, `IMPORTACION` | Origen del movimiento |
| `ReceiptStatus` | `IMPORTADO`, `CONCILIADO`, `REVISAR` | Estado de revisión del comprobante |
| `UserRole` | `ADMIN`, `CONSULTA` | Rol de acceso |
| `AuditAction` | `CREAR`, `MODIFICAR`, `ELIMINAR`, `LOGIN`, `IMPORTAR` | Acción auditada |
| `ImportStatus` | `PENDIENTE`, `EN_CURSO`, `COMPLETADO`, `FALLIDO` | Estado de corrida de importación |
| `ProductCategory` | `TINTURA`, `OXIDANTE`, `TRATAMIENTO`, `ACCESORIO`, `OTRO` | Categoría de producto |
| `StockMovementType` | `ENTRADA`, `SALIDA`, `AJUSTE` | Tipo de movimiento de stock |
| `StockMovementReason` | `COMPRA_PROVEEDOR`, `VENTA`, `AJUSTE_INVENTARIO`, `DEVOLUCION`, `OTRO` | Motivo de stock |

## Relaciones

- `Client` 1:N `LedgerEntry`.
- `Client` 1:N `Receipt`.
- `Receipt` 1:N `ReceiptItem`.
- `Receipt` 1:0..1 `LedgerEntry` por `LedgerEntry.comprobanteId` (único).
- `ReceiptItem` N:0..1 `ProductVariant` (`varianteId` opcional).
- `Product` 1:N `ProductVariant`.
- `ProductVariant` 1:N `StockMovement`.
- `StockMovement` N:0..1 `Receipt` (`comprobanteId` opcional).
- `User` 1:N `LedgerEntry` (`creadoPorId`).
- `User` 1:N `StockMovement` (`creadoPorId`).
- `User` 1:N `AuditLog` (opcional).
- `ImportRun` no se relaciona por FK con filas importadas en v1; el vínculo se registra en `detalle`/reporte.
- `LedgerEntry` 1:1 `LedgerEntry` (`anulacionDeId`, único) — el contraasiento apunta a su movimiento original, bajo la relación `LedgerAnulacion`.
- `LedgerEntry` 1:0..1 `LedgerEntry` (`contraasiento`) — un original puede tener como máximo un contraasiento, porque `anulacionDeId` es único.

## Índices

| Tabla | Índice | Motivo |
|---|---|---|
| `Client` | `nombreNormalizado` único | Evita duplicados por mayúsculas/tildes/espacios |
| `Client` | `activo` | Listado de clientas activas |
| `LedgerEntry` | `(clienteId, fecha)` | Historial por clienta ordenado por fecha |
| `LedgerEntry` | `clienteId` | Cálculo de saldo por clienta |
| `LedgerEntry` | `comprobanteId` único (cuando no es nulo) | Evita vincular dos movimientos al mismo comprobante |
| `Receipt` | `(clienteId, fecha)` | Consulta de comprobantes por clienta |
| `Receipt` | `estado` | Cola de revisión de comprobantes |
| `ReceiptItem` | `(comprobanteId, orden)` | Orden estable de ítems |
| `ReceiptItem` | `varianteId` | Trazabilidad de ventas por variante |
| `Product` | `(nombre, marca)` | Búsqueda de catálogo |
| `ProductVariant` | `(productoId, color, volumen)` único (`NULLS NOT DISTINCT`) | Evita variantes duplicadas |
| `ProductVariant` | `sku` único (cuando no es nulo) | Código opcional |
| `StockMovement` | `(varianteId, creadoEn)` | Historial de stock por variante |
| `StockMovement` | `comprobanteId` | Trazabilidad por comprobante |
| `User` | `usuario` único | Login |
| `AuditLog` | `(entidad, entidadId)` | Historial por entidad |
| `AuditLog` | `creadoEn` | Consulta cronológica |
| `ImportRun` | `sha256` | Detectar reimportación del mismo archivo |
| `ImportRun` | `iniciadoEn` | Historial de corridas |

## Cálculo de saldo

- Saldo de clienta: `SUM(LedgerEntry.importe)` de todos los movimientos de la clienta.
- Saldo positivo: la clienta debe.
- Saldo negativo: saldo a favor de la clienta.
- No hay borrado físico de movimientos; la anulación se registra con contraasiento (`05`), por lo que la suma sigue siendo la fuente válida.
- Los importes se almacenan como `Decimal(12,2)`. Los cálculos en servicio usan redondeo half-up a 2 decimales.

## Stock

- `stockActual` se materializa en `ProductVariant` por rendimiento de lectura.
- `SUM(StockMovement.cantidad)` es la fuente de verificación.
- La actualización es transaccional (movimiento + stockActual).
- No se permite stock negativo.
- El faltante se calcula: `max(0, stockDeseado - stockActual)`.

## Borrado y estados

- **Clienta**: baja lógica con `activo = false`. No se borra si tiene movimientos o comprobantes asociados.
- **LedgerEntry**: no se elimina. Se anula con contraasiento y auditoría. La anulación crea un contra-asiento tipo `AJUSTE` (o `COMPRA` con concepto) que apunta al original mediante `anulacionDeId`; no hay borrado físico.
- **Receipt / ReceiptItem**: en v1 no se eliminan físicamente desde UI normal; las correcciones se hacen por edición limitada o nueva importación revisada. Los registros importados quedan trazados.
- **Product / ProductVariant**: baja lógica con `activo = false`; no se borran si tienen movimientos.
- **StockMovement**: inmutable.
- **User**: baja lógica con `activo = false`.
- **AuditLog / ImportRun**: inmutables.

## Datos que NO se guardan

- Saldo corriente materializado por clienta.
- Contenido binario de comprobantes/fotos en v1.
- Contraseñas en claro, tokens JWT, secretos.
- Datos sensibles innecesarios (DNI, domicilio completo, datos de salud). Solo se guardan contacto mínimo necesario para operar la cuenta (`telefono`, `alias`).
- URLs firmadas ni credenciales de proveedores.
