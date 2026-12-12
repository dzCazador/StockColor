# 06 — Stock y productos

## Objetivo

Controlar el stock de productos del salón con una lógica simple: saber qué hay, qué falta comprar y dejar trazabilidad de cada entrada/salida.

## Alcance v1

- Catálogo de productos y variantes.
- Stock actual y stock deseado por variante.
- Cálculo de faltante para reposición.
- Movimientos de stock auditados (entrada, salida, ajuste).
- Descuento opcional de stock al vender desde comprobantes.
- Seed inicial del catálogo Framesi Glamour y oxidantes.

Fuera de alcance v1: órdenes de compra a proveedor, costo/promedio, lotes/vencimientos, código de barras, múltiples depósitos.

## Catálogo

### Product

Producto genérico (ej. "FRAMCOLOR GLAMOUR", "Oxidante Framesi", "Shampoo"). Define marca y categoría.

### ProductVariant

Variante concreta que realmente tiene stock:

| Tipo de producto | Variantes | Ejemplo |
|---|---|---|
| Simple | Una variante única (sin color ni volumen) | Shampoo genérico |
| Tintura | Una por color | `6.34` Rubio oscuro dorado cobre |
| Oxidante | Una por volumen | `20 vol` |

Regla: la combinación (`productoId`, `color`, `volumen`) es única. Un producto simple tiene una sola variante con `color = null` y `volumen = null`.

## Stock actual y stock deseado

Cada `ProductVariant` tiene:

- `stockActual`: cantidad disponible hoy.
- `stockDeseado`: cantidad objetivo que la titular quiere tener para trabajar tranquila.

Ambos son `Decimal(12,2)`, >= 0.

`stockActual` es materializado para lectura rápida, pero la fuente de verificación es la suma de `StockMovement.cantidad`.

## Faltante y reposición

Faltante por variante:

```text
faltante = max(0, stockDeseado - stockActual)
```

La pantalla de reposición muestra solo variantes con faltante > 0, agrupadas por marca/proveedor (marca del producto en v1). Exportable a CSV.

## Movimientos de stock

| Tipo | Efecto | Motivo típico |
|---|---:|---|
| `ENTRADA` | Suma stock | Compra a proveedor, devolución |
| `SALIDA` | Resta stock | Venta, consumo interno |
| `AJUSTE` | Suma o resta | Conteo físico, corrección |

Reglas:
- Todo cambio de stock crea un `StockMovement`.
- La creación del movimiento y la actualización de `stockActual` ocurren en la misma transacción.
- `motivo` usa `StockMovementReason` (`COMPRA_PROVEEDOR`, `VENTA`, `AJUSTE_INVENTARIO`, `DEVOLUCION`, `OTRO`).
- Se registra `AuditLog` (entidad `StockMovement`).
- No se borran movimientos.

## Venta y descuento de stock

Cuando un `ReceiptItem` tiene `varianteId` informado:

1. Se crea el comprobante/ítem.
2. Se crea un `StockMovement` de `SALIDA` con motivo `VENTA` y `comprobanteId`.
3. Se descuenta `cantidad` del ítem de la variante.

Si el ítem no tiene `varianteId`, no afecta stock (compatibilidad con cargas históricas/manuales).

## Nunca stock negativo

Si una salida/ajuste deja `stockActual < 0`:

- La operación se rechaza.
- Error de negocio: `STOCK_INSUFICIENTE` (409).
- No se crea movimiento parcial.
- La corrección se hace con un `AJUSTE_INVENTARIO` o cargando la entrada correspondiente.

## Catálogo inicial (seed)

Seed inicial (T-08): Framesi FRAMCOLOR GLAMOUR 2026.

### Oxidantes Framesi (por volumen)

Producto: Oxidante Framesi (`OXIDANTE`, marca Framesi). Variantes:

| Volumen |
|---:|
| 5 |
| 10 |
| 20 |
| 30 |
| 40 |

### Tinturas FRAMCOLOR GLAMOUR (por color)

Producto: FRAMCOLOR GLAMOUR (`TINTURA`, marca Framesi). 86 tonos:

| Grupo | Tonos |
|---|---|
| Naturals | 1, 3, 4, 5, 6, 7, 8, 9, 10 |
| Ambers | 6.42, 8.42 |
| Natural Ashes | 5.041, 6.041, 7.041, 8.041, 9.041, 10.041 |
| Ultra Lifts | 9.16, 11P, 11PA, 11V, 11A, 9P, US, 12.1, 12.16 |
| Frozen | 7.112, 9.112 |
| Matts | 6.22, 8.22, 9.22 |
| Golds | 5.3, 6.3, 7.3, 8.3, 9.3, 10.3 |
| Pearls | 10.21, 12.21 |
| Olives | 5.14, 6.14, 8.14 |
| Chocolates | 5.36, 6.36, 7.36, 8.36, 10.36, 11.36 |
| Irish | 4.46, 5.46, 6.46, 7.46 |
| Sands | 8.43, 9.43, 10.43, 11.43 |
| Auburns | 5.6, 6.6, 7.6, 8.6 |
| Copper Golds | 5.34, 6.34, 7.34, 8.34, 9.34 |
| Coral Blonde | 6.344, 8.344 |
| Reds | 6.66, 7.66, 8.66, 11.66, 7.62, 9.62, 4.064, 5.064, 6.064 |
| Violets | 6.26, 7.26, 8.26 |
| Silver Violet | 6.226, 7.226, 8.226, 9.226 |
| Cool Natural | 5.61, 6.61, 7.61, 8.61 |
| Pure Colors | E-1, E-2, E-3, E-4, E-5 |

El seed crea productos y variantes con `stockActual = 0` y `stockDeseado = 0` salvo que se defina otro valor inicial al importar/cargar.

## Casos de prueba

1. Entrada de 3 unidades suma stockActual.
2. Salida de 1 unidad resta stockActual.
3. Ajuste -2 corrige stockActual.
4. Salida mayor al stockActual => `STOCK_INSUFICIENTE`, sin movimiento.
5. Venta con `ReceiptItem.varianteId` descuenta stock.
6. `stockDeseado = 5` y `stockActual = 2` => faltante 3.
7. `stockActual >= stockDeseado` => faltante 0.
8. Variante inactiva no aparece en reposición por defecto.
9. `SUM(StockMovement.cantidad)` coincide con `stockActual`.
10. Producto simple (sin color/volumen) funciona con una única variante.
