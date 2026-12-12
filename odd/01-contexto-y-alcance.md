# 01 — Contexto y alcance

## Problema

Las cuentas corrientes de las clientas de la peluquería se llevan en `doc/Peluqueras.xls` (BIFF8, Excel 97-2003). El archivo tiene 19 hojas: una de resumen (`Valores`), 16 hojas por clienta con comprobantes y un libro mayor en paralelo, y dos hojas de referencia (`Lista Precios`, `Hoja8`). Para saber cuánto debe una clienta hay que abrir la planilla, ubicar la hoja correcta y leer celdas calculadas a mano. Los saldos del ledger son confiables, pero los comprobantes no cuadran contra el ledger en 10 de 16 hojas (desvío total ARS 827.105), hay nombres duplicados (`Roxy` / `Roxana Gutierrez`), una deuda sin hoja de detalle (Romy Fuentealba, ARS 75.200) y bloques de comprobantes viejos o duplicados. La planilla no deja historial de quién cambió qué, no se puede consultar desde el celular y no escala.

## Objetivo

Una aplicación web simple para consultar y registrar la cuenta corriente de cada clienta:

1. **Consultar**: ver el saldo actual de cada clienta, los días desde el último movimiento y el detalle de movimientos.
2. **Registrar**: cargar compras, pagos, ajustes y reestructuraciones con fecha, concepto, importe y medio de pago.
3. **Auditar**: saber quién cargó cada movimiento y poder anular con contraasiento (sin borrado físico).

## Usuarias

| Usuaria | Necesidad | Rol en la app |
|---|---|---|
| Titular (dueña) | Consultar saldos, cargar movimientos, revisar historial | `ADMIN` |
| Consulta futura (solo lectura) | Ver saldos sin poder modificar | `CONSULTA` (fuera de uso en v1) |

## Objetivos medibles

- Consultar el saldo de una clienta en menos de 10 segundos desde que se abre la app.
- Registrar un movimiento (compra o pago) en menos de 1 minuto.
- Ver el historial completo de una clienta ordenado por fecha, con saldo resultante visible por cálculo.
- No perder el historial: ningún movimiento se borra físicamente; las correcciones quedan registradas.
- Costo mensual de infraestructura: $0 en el plan gratuito, con sus límites documentados (`03`).

## Alcance v1

- Login con la cuenta `ADMIN` de la titular.
- ABM de clientas (alta, edición de datos de contacto, baja lógica con `activo`).
- Registro de movimientos de cuenta corriente: compra, pago, ajuste y reestructuración.
- Anulación de un movimiento mediante contraasiento y nota, con registro de auditoría.
- Listado de clientas con saldo calculado, fecha y días sin movimiento, y búsqueda por nombre.
- Detalle de cuenta corriente por clienta con movimientos y saldo total.
- Carga de comprobantes como respaldo de detalle (sin conciliación automática contra el ledger).
- Importación única de `doc/Peluqueras.xls` mediante script (`07`), con reporte y revisión manual.
- Registro de auditoría de altas, cambios, anulaciones, login e importaciones.
- Exportación CSV del listado de saldos.
- Despliegue documentado en Render + Supabase (`12`).

## Fuera de alcance v1

- Impresión desde la app. Si hace falta un archivo, se exporta a CSV.
- Recordatorios por WhatsApp, email o SMS.
- Almacenamiento de fotos de comprobantes (se evalúa en fase posterior).
- Conciliación automática entre comprobantes y ledger.
- Cobro en línea, facturación electrónica o integración con AFIP.
- Control de stock de productos o precios de venta.
- Múltiples peluquerías o sucursales.
- App móvil nativa. La web debe verse bien en celular.
- Tests automatizados generados por el agente (ver `12`).

## Glosario

| Término | Significado en esta app |
|---|---|
| Clienta | Persona con cuenta corriente. Se identifica por nombre normalizado |
| Cuenta corriente | Historial de movimientos de una clienta; el saldo es la suma de sus importes |
| Movimiento / LedgerEntry | Registro contable de la cuenta: compra, pago, ajuste o reestructuración |
| Compra | Movimiento con importe positivo: aumenta la deuda de la clienta |
| Pago | Movimiento con importe negativo: disminuye la deuda |
| Ajuste | Corrección manual con importe positivo o negativo; requiere nota |
| Restructure | Reestructuración de deuda (importe positivo) acordada con la clienta |
| Saldo | `SUM(importe)` de los movimientos no anulados de la clienta. Positivo = debe; negativo = saldo a favor |
| Saldo a favor | Saldo negativo: la clienta pagó de más o tiene crédito |
| Contraasiento | Movimiento inverso que anula otro movimiento; ambos quedan en el historial |
| Comprobante / Receipt | Detalle de una compra (productos, cantidades, totales). Respaldo, no fuente de saldo |
| Ítem de comprobante | Línea de producto dentro de un comprobante |
| Importación | Carga única de la planilla histórica mediante script |
| Días sin movimiento | Días calendario entre la fecha del último movimiento y la fecha actual |

## Criterios de éxito de la fase 1

1. La usuaria encuentra el saldo y el historial de las 16 clientas importadas desde la planilla.
2. Se puede registrar una compra y un pago desde el celular y ver el saldo actualizado.
3. Anular un movimiento genera un contraasiento visible y deja trazabilidad en auditoría.
4. Ningún endpoint de datos responde sin sesión válida.
5. El checklist manual de cuentas de `13-verificacion-y-criterios.md` pasa sobre los datos importados.


