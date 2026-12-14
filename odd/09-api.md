# 09 — API

Base: `/api`. Autenticación: `Authorization: Bearer <JWT>` salvo endpoints públicos. Respuestas en JSON.

## Convenciones

### Respuesta exitosa

```json
{ "success": true, "data": {}, "meta": { "total": 0, "limit": 20, "offset": 0 } }
```

`meta` solo aparece en listados paginados.

### Respuesta de error

```json
{ "code": "VALIDATION_ERROR", "message": "Mensaje legible" }
```

### Paginación

- `limit` (default 20, máximo 100).
- `offset` (default 0).
- `meta = { total, limit, offset }`.

### Autenticación y autorización

- Guard JWT global.
- `@Public()` solo en login y health.
- Roles con `@Roles('ADMIN')` o `@Roles('ADMIN', 'CONSULTA')`.
- Swagger en `/api` (desactivable en producción por env).

### Estado de implementación

| Estado | Significado |
|---|---|
| `Scaffold` | Debe existir en el bootstrap técnico (T-03/T-05) |
| `Pendiente` | Se implementa en tareas funcionales posteriores |

## Autenticación

| Método | Ruta | Acceso | Estado | Descripción |
|---|---|---|---|---|
| POST | `/auth/login` | Público | Scaffold | Recibe `usuario` y `clave`. Devuelve JWT y datos del usuario |
| GET | `/auth/me` | `ADMIN`, `CONSULTA` | Scaffold | Devuelve usuario autenticado y rol |

### POST /auth/login

Request:

```json
{ "usuario": "admin", "clave": "********" }
```

Response `data` (implementado; coincide con `auth.controller.ts` y el frontend):

```json
{
  "token": "<jwt>",
  "usuario": "admin",
  "rol": "ADMIN"
}
```

## Clientas

| Método | Ruta | Acceso | Estado | Descripción |
|---|---|---|---|---|
| GET | `/clientas` | `ADMIN`, `CONSULTA` | Pendiente | Lista clientas con saldo calculado y filtros |
| POST | `/clientas` | `ADMIN` | Pendiente | Crea una clienta |
| GET | `/clientas/:id` | `ADMIN`, `CONSULTA` | Pendiente | Detalle de clienta y saldo |
| PATCH | `/clientas/:id` | `ADMIN` | Pendiente | Actualiza datos (nombre, alias, teléfono, activo) |

### GET /clientas

Query params:

| Parámetro | Regla |
|---|---|
| `q` | Opcional. Busca por nombre/alias normalizado |
| `activo` | Opcional. `true`/`false` |
| `conSaldo` | Opcional. `true` para saldo distinto de 0 |
| `limit` | Opcional. Default 20, máximo 100 |
| `offset` | Opcional. Default 0 |

`data` (ítem): `{ id, nombre, alias, telefono, activo, saldo, ultimoPagoAt, ultimaCompraAt, diasSinPago, diasDesdeUltimaCompra, pagoVencido }`.

`ultimoPagoAt` es la fecha del último movimiento `PAGO` no anulado. La alerta (`pagoVencido`) se activa cuando `saldo > 0` y pasaron más de 30 días desde que empezó la deuda actual: el primer movimiento que dejó el saldo en positivo después del último saldo en $0 (o desde la primera compra si nunca quedó en $0). Con `saldo <= 0` no hay alerta. `ultimoPagoAt` y `ultimaCompraAt` se exponen como referencia.

## Movimientos

| Método | Ruta | Acceso | Estado | Descripción |
|---|---|---|---|---|
| GET | `/clientas/:id/movimientos` | `ADMIN`, `CONSULTA` | Pendiente | Lista movimientos de la clienta |
| POST | `/clientas/:id/movimientos` | `ADMIN` | Pendiente | Crea un movimiento de cuenta corriente |
| GET | `/movimientos/:id` | `ADMIN`, `CONSULTA` | Pendiente | Detalle de un movimiento |
| POST | `/movimientos/:id/anular` | `ADMIN` | Pendiente | Crea contraasiento y registra auditoría |

### POST /clientas/:id/movimientos

Request:

```json
{
  "fecha": "2026-12-12",
  "tipo": "PAGO",
  "concepto": "Pago parcial",
  "importe": 40000.00,
  "medioPago": "TRANSFERENCIA",
  "comprobanteId": null,
  "nota": "Transferencia comprobada"
}
```

Reglas:
- `tipo` en `COMPRA|PAGO|AJUSTE`.
- `importe` se recibe como valor absoluto para `COMPRA` y `PAGO`; el servidor aplica signo. Para `AJUSTE` se recibe `importe` absoluto y `direccion` (`SUMA`/`RESTA`) o signo explícito (definir en implementación, default recomendado: `direccion`).
- `medioPago` obligatorio cuando `tipo = PAGO`.
- `nota` obligatoria cuando `tipo = AJUSTE`.

### POST /movimientos/:id/anular

Request:

```json
{ "nota": "Carga duplicada" }
```

Response `data`: movimiento original y contraasiento creado.

## Comprobantes

| Método | Ruta | Acceso | Estado | Descripción |
|---|---|---|---|---|
| GET | `/comprobantes` | `ADMIN`, `CONSULTA` | Pendiente | Lista comprobantes con filtros |
| POST | `/comprobantes` | `ADMIN` | Pendiente | Crea comprobante manual |
| GET | `/comprobantes/:id` | `ADMIN`, `CONSULTA` | Pendiente | Detalle con ítems |

### GET /comprobantes

Query params: `clienteId`, `estado`, `desde`, `hasta`, `limit`, `offset`.

## Importaciones

| Método | Ruta | Acceso | Estado | Descripción |
|---|---|---|---|---|
| POST | `/importaciones` | `ADMIN` | Pendiente (futuro) | Dispara importación controlada. En v1 la importación se ejecuta por script CLI (`07`) |
| GET | `/importaciones` | `ADMIN` | Pendiente (futuro) | Lista corridas de importación |

## Auditoría

| Método | Ruta | Acceso | Estado | Descripción |
|---|---|---|---|---|
| GET | `/auditoria` | `ADMIN` | Pendiente | Historial filtrable de auditoría |

Query params: `entidad`, `entidadId`, `usuarioId`, `accion`, `desde`, `hasta`, `limit`, `offset`.

## Productos y stock

| Método | Ruta | Acceso | Estado | Descripción |
|---|---|---|---|---|
| GET | `/productos` | `ADMIN` | Pendiente | Lista productos y variantes con stock |
| POST | `/productos` | `ADMIN` | Pendiente | Crea producto |
| GET | `/productos/:id` | `ADMIN` | Pendiente | Detalle de producto y variantes |
| PATCH | `/productos/:id` | `ADMIN` | Pendiente | Actualiza producto |
| POST | `/productos/:id/variantes` | `ADMIN` | Pendiente | Crea variante (color/volumen) |
| PATCH | `/variantes/:id` | `ADMIN` | Pendiente | Actualiza variante (`stockDeseado`, activo, sku) |
| GET | `/variantes/:id/movimientos` | `ADMIN` | Pendiente | Historial de movimientos de stock |
| GET | `/stock/movimientos` | `ADMIN` | Pendiente | Lista global de movimientos de stock |
| POST | `/stock/movimientos` | `ADMIN` | Pendiente | Crea movimiento de stock (entrada/salida/ajuste) |
| GET | `/reposicion` | `ADMIN` | Pendiente | Lista variantes con faltante (`max(0, stockDeseado - stockActual)`) |
| GET | `/reposicion/export` | `ADMIN` | Pendiente | Exporta reposición en CSV |

### POST /stock/movimientos

Request:

```json
{
  "varianteId": "<uuid>",
  "tipo": "SALIDA",
  "cantidad": 1,
  "motivo": "VENTA",
  "comprobanteId": "<uuid>",
  "nota": "Venta mostrador"
}
```

Reglas:
- `cantidad` > 0.
- El servidor aplica signo según `tipo` (`ENTRADA` suma, `SALIDA` resta, `AJUSTE` según `direccion` o signo explícito definido en implementación).
- Si el resultado deja `stockActual < 0`, responde `409 STOCK_INSUFICIENTE`.
- La operación crea `StockMovement` y actualiza `ProductVariant.stockActual` en la misma transacción.

## Salud

| Método | Ruta | Acceso | Estado | Descripción |
|---|---|---|---|---|
| GET | `/health` | Público | Scaffold | Estado del servicio y la base |

Response `data`:

```json
{ "status": "ok", "database": "up" }
```

Cuando la base no está disponible, `status` y `database` reflejan degradación (`database: "down"`); el proceso igual levanta si falta `DATABASE_URL` solo cuando la validación de entorno lo permite según configuración del bootstrap (ver `12`).

## Errores de negocio

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body/query inválido |
| 401 | `UNAUTHENTICATED` | Sin token o token vencido |
| 401 | `INVALID_CREDENTIALS` | Login inválido |
| 403 | `FORBIDDEN` | Rol sin permiso |
| 404 | `NOT_FOUND` | Recurso inexistente |
| 409 | `DUPLICATE_CLIENT` | `nombreNormalizado` ya existe |
| 409 | `DUPLICATE_IMPORT` | Archivo ya importado (mismo sha256) |
| 409 | `DUPLICATE_VARIANT` | Ya existe una variante con ese color/volumen para el producto |
| 409 | `MOVEMENT_ALREADY_VOIDED` | El movimiento ya tiene contraasiento |
| 409 | `STOCK_INSUFICIENTE` | La salida/ajuste dejaría stock negativo |
| 422 | `INVALID_AMOUNT` | Importe cero o inválido para el tipo |
| 422 | `INVALID_MOVEMENT_STATE` | Anulación no permitida |
| 429 | `RATE_LIMITED` | Demasiados intentos de login |

## Notas de consistencia

- Los nombres de campos JSON usan camelCase en inglés (`clienteId`, `creadoEn`, `medioPago`) alineados al schema Prisma.
- Los paths usan español según decisión de producto (`/clientas`, `/movimientos`, `/comprobantes`, `/importaciones`, `/auditoria`).
- Los endpoints marcados `Pendiente` no bloquean el scaffold (T-03/T-05), pero su contrato queda fijo para implementación futura.




