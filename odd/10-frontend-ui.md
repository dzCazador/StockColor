# 10 — Frontend y UI

## Stack

Next.js 16.3.5 (App Router), React 19.2.8, TypeScript 6, Tailwind v4 CSS-first (sin `tailwind.config`), radix-ui, class-variance-authority, clsx, lucide-react, sonner.

Build de producción: `output: "export"` en `frontend/out`, servido por el backend Nest.

## Mapa de pantallas

| Ruta | Propósito | Rol | Estado |
|---|---|---|---|
| `/login` | Inicio de sesión | Público | Scaffold |
| `/` | Redirección a `/clientas` | `ADMIN`, `CONSULTA` | Scaffold |
| `/clientas` | Listado de clientas con saldo y búsqueda | `ADMIN`, `CONSULTA` | Pendiente (estructura base en scaffold) |
| `/clientas/detalle?id=<uuid>` | Detalle de clienta, movimientos y saldo | `ADMIN`, `CONSULTA` | Pendiente |
| `/movimientos/nuevo?clienteId=<uuid>` | Alta de movimiento | `ADMIN` | Pendiente |
| `/comprobantes` | Listado de comprobantes y estado de revisión | `ADMIN`, `CONSULTA` | Pendiente |
| `/stock` | Productos y variantes con stock actual/deseado/faltante | `ADMIN` | Pendiente |
| `/stock/detalle?id=<uuid>` | Detalle de producto/variante e historial de movimientos | `ADMIN` | Pendiente |
| `/stock/movimiento?varianteId=<uuid>` | Registrar entrada/salida/ajuste de stock | `ADMIN` | Pendiente |
| `/reposicion` | Faltantes agrupados por marca, export CSV | `ADMIN` | Pendiente |
| `/importar` | Ejecutar/revisar importación (operación controlada) | `ADMIN` | Pendiente |
| `/admin/auditoria` | Historial de auditoría | `ADMIN` | Pendiente |
| `/admin/usuarios` | Gestión de usuarios | `ADMIN` | Pendiente |
| `/ayuda` | Guía corta de uso | `ADMIN`, `CONSULTA` | Pendiente |

Rutas con parámetros usan query string (`?id=`, `?clienteId=`) porque el export estático no soporta segmentos dinámicos prerenderizados para datos runtime.

## Shell y navegación

- Layout autenticado con navegación lateral simple (desktop) y menú colapsable (móvil).
- Ítems visibles según rol. El ocultamiento es cosmético; la API valida permisos.
- Secciones principales: Clientas, Comprobantes, Stock, Reposición, Importar, Auditoría, Usuarios, Ayuda.
- Header con nombre de la app (`StockColor`), usuaria actual y acción de salir.
- Contenido principal con ancho legible y espacio para tablas/listas.

## Autenticación en cliente

- Token y datos de sesión en `sessionStorage` bajo la clave `sc.session`.
- Helper único `apiFetch`:
  - agrega `Authorization: Bearer <token>` cuando hay sesión;
  - no dispara requests protegidos sin token;
  - ante `401` limpia sesión y redirige a `/login`.
- `RequireAuth` (client component) protege rutas privadas.
- Login: formulario usuario/clave, mensaje de error genérico, sin detalles técnicos.
- Logout: borra `sc.session` y navega a `/login`.

## Apariencia

Cinco temas: `light | dark | navy | gray | black`.

- Implementados con tokens CSS (Tailwind v4 CSS-first) y clase/atributo en `html` o `body`.
- Persistencia en `localStorage` (clave de tema de UI).
- Aplicación pre-pintado para evitar flash incorrecto (script inline temprano en layout).
- Selector de tema en el shell.
- Contraste suficiente y foco visible en todos los temas.

## Patrones de UI

- **Sin `window.confirm`**: confirmaciones con `ConfirmDialog` basado en radix.
- **Feedback**: `toast` de sonner para éxito/error de acción.
- **Errores de sección**: banner con mensaje y botón "Reintentar".
- **Estados vacíos**: componente `EmptyState` con acción sugerida.
- **Carga**: skeletons con forma de tabla/tarjeta, no spinner bloqueante.
- **Fechas**: formato argentino (dd/mm/aaaa), date-only para movimientos.
- **Importes**: ARS con separador local, dos decimales.
- **Accesibilidad**: labels, foco visible, navegación por teclado, `aria-*` en diálogos/combobox.
- **Responsive**: mobile-first para consulta rápida en celular; tablas con scroll horizontal o vista de tarjetas en móvil.

## Pantalla de clientas

Lista principal (`/clientas`):

- Caja de búsqueda por nombre/alias.
- Filtros simples: activas/inactivas, con saldo, saldo a favor.
- Tabla/tarjetas con: nombre, saldo, último movimiento, días sin movimiento, estado.
- Acción "Nueva clienta" (solo `ADMIN`).
- Click en fila abre `/clientas/detalle?id=...`.

Estados:
- Vacío: "No hay clientas para mostrar".
- Sin resultados: "No hay resultados para «{q}»".

## Detalle de clienta

Ruta: `/clientas/detalle?id=<uuid>`

- Encabezado: nombre, alias, teléfono, estado activo.
- Resumen: saldo actual, último movimiento, días sin movimiento.
- Sección **Cuenta corriente**: tabla de movimientos (fecha, tipo, concepto, importe, medio de pago, origen, nota). Siempre visible; si no hay movimientos muestra `EmptyState` ("Sin movimientos").
- Sección **Comprobantes**: listado/resumen de comprobantes. Siempre visible; si no hay comprobantes muestra `EmptyState` ("Sin comprobantes").
- Acción `ADMIN`: "Nuevo movimiento", "Anular" (con `ConfirmDialog` + nota).
- Acción `ADMIN`: editar datos de clienta.

No se muestra saldo corrido persistido; si se muestra acumulado por fila, es cálculo de presentación.

## Alta de movimiento

Ruta: `/movimientos/nuevo?clienteId=<uuid>`

Campos:
- Fecha (default hoy).
- Tipo (`COMPRA`, `PAGO`, `AJUSTE`, `RESTRUCTURE`).
- Concepto.
- Importe (valor absoluto).
- Dirección del ajuste (solo `AJUSTE`: suma/resta).
- Medio de pago (solo `PAGO`).
- Nota (obligatoria en `AJUSTE`; opcional en otros).
- Comprobante asociado (opcional, selector simple cuando exista).

Reglas UI:
- No permitir enviar importe <= 0.
- Mostrar vista previa del signo resultante.
- Confirmar anulación desde detalle con diálogo, no desde este formulario.

## Stock

### Listado `/stock`

- Búsqueda por nombre, marca o color/volumen.
- Filtros: categoría, activos, solo con faltante.
- Tabla por variante: producto, marca, variante (color/volumen), stock actual, stock deseado, faltante.
- Acciones `ADMIN`: nuevo producto, editar variante, registrar movimiento.

### Detalle `/stock/detalle?id=`

- Datos del producto y la variante.
- Stock actual, stock deseado, faltante.
- Historial de movimientos (fecha, tipo, cantidad, motivo, comprobante, nota, usuaria).
- Acción `ADMIN`: registrar movimiento.

### Movimiento `/stock/movimiento?varianteId=`

- Tipo (`ENTRADA`, `SALIDA`, `AJUSTE`).
- Cantidad.
- Motivo.
- Nota opcional.
- Muestra stock resultante estimado; bloquea envío si quedaría negativo.

### Reposición `/reposicion`

- Solo variantes con `faltante > 0`.
- Agrupado por marca/categoría.
- Columnas: producto, variante, stock actual, stock deseado, faltante.
- Acción: exportar CSV.

## Importación

Ruta: `/importar` (`ADMIN`).

En v1 la importación real se ejecuta por script (`07`). La pantalla debe:
- Explicar el flujo (script, reporte JSON, revisión).
- Mostrar último `ImportRun` conocido cuando el endpoint exista (Pendiente).
- Permitir descargar/ver resumen del reporte cuando esté disponible (Pendiente).
- No subir el XLS por navegador en v1.

## Lo que la UI nunca muestra

- `claveHash`, JWT, secretos o variables de entorno.
- IDs internos en textos visibles (pueden estar en la URL/query técnica).
- Nombres de tablas o campos internos de Prisma.
- Mensajes de stack trace o SQL.
- Saldos calculados desde comprobantes como si fueran saldo contable.

