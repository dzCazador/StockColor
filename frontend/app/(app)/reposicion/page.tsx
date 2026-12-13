"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Dialog } from "radix-ui";
import { Copy, Download, Printer, Search, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../services/api";
import { formatearCantidad, formatearFecha } from "../../services/format";
import {
  CATEGORIAS_PRODUCTO,
  descargarReposicionCsv,
  etiquetaVariante,
  listarReposicion,
  type CategoriaProducto,
  type Paginacion,
  type ReposicionItem,
} from "../../services/stock";

type Filtros = {
  marca: string;
  categoria: "" | CategoriaProducto;
};

type LineaPedido = ReposicionItem & {
  cantidadPedida: number;
};

const FILTROS_INICIALES: Filtros = {
  marca: "",
  categoria: "",
};

const LIMITE = 20;

function rangoTexto(meta: Paginacion, cantidad: number): string {
  if (meta.total === 0 || cantidad === 0) return "Mostrando 0 de 0";
  const desde = meta.offset + 1;
  const hasta = meta.offset + cantidad;
  return `Mostrando ${desde}–${hasta} de ${meta.total}`;
}

function nombreGrupoMarca(marca: string | null): string {
  const limpia = marca?.trim();
  return limpia ? limpia : "Sin marca";
}

function cantidadInicial(faltante: string): string {
  const numero = Number(faltante);
  if (!Number.isFinite(numero) || numero <= 0) return "0";
  return String(Math.trunc(numero));
}

function parseCantidadPedido(value: string | undefined): number {
  if (value === undefined) return 0;
  const texto = value.trim();
  if (!/^\d+$/.test(texto)) return 0;
  const numero = Number(texto);
  if (!Number.isFinite(numero) || numero < 0) return 0;
  return numero;
}

function fechaNegocioArgentina(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function slugMarca(marca: string): string {
  const base = marca
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const slug = base.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug || "sin-marca";
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function nombreProductoLinea(item: ReposicionItem): string {
  const variante = etiquetaVariante(item);
  return variante === "único" ? item.producto : `${item.producto} ${variante}`;
}

function construirTextoPedido(marca: string, fecha: string, lineas: LineaPedido[]): string {
  const fechaVisible = formatearFecha(fecha);
  const total = lineas.reduce((acum, linea) => acum + linea.cantidadPedida, 0);
  const detalle = lineas.map((linea) => {
    const variante = etiquetaVariante(linea);
    const nombre = variante === "único" ? linea.producto : `${linea.producto} ${variante}`;
    return `- ${nombre}: pedir ${linea.cantidadPedida} (actual ${formatearCantidad(linea.stockActual)}, deseado ${formatearCantidad(linea.stockDeseado)}, faltante ${formatearCantidad(linea.faltante)})`;
  });
  return [
    `Pedido de reposición - ${marca}`,
    `Fecha: ${fechaVisible}`,
    "",
    ...detalle,
    "",
    `Total unidades: ${total}`,
  ].join("\n");
}

function construirCsvPedido(marca: string, lineas: LineaPedido[]): string {
  const encabezado = "marca,producto,variante,stock_actual,stock_deseado,faltante,cantidad_pedida";
  const filas = lineas.map((linea) =>
    [
      marca,
      linea.producto,
      etiquetaVariante(linea),
      linea.stockActual,
      linea.stockDeseado,
      linea.faltante,
      String(linea.cantidadPedida),
    ]
      .map((valor) => csvEscape(String(valor)))
      .join(","),
  );
  return `\uFEFF${[encabezado, ...filas].join("\r\n")}\r\n`;
}

function descargarBlob(nombreArchivo: string, contenido: string, tipo: string): void {
  const blob = new Blob([contenido], { type: tipo });
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = nombreArchivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function imprimirPedido(marca: string, fecha: string, lineas: LineaPedido[]): void {
  const fechaVisible = formatearFecha(fecha);
  const total = lineas.reduce((acum, linea) => acum + linea.cantidadPedida, 0);
  const filas = lineas
    .map(
      (linea) => `
        <tr>
          <td>${escapeHtml(linea.producto)}</td>
          <td>${escapeHtml(etiquetaVariante(linea))}</td>
          <td>${escapeHtml(formatearCantidad(linea.stockActual))}</td>
          <td>${escapeHtml(formatearCantidad(linea.stockDeseado))}</td>
          <td>${escapeHtml(formatearCantidad(linea.faltante))}</td>
          <td><strong>${linea.cantidadPedida}</strong></td>
        </tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Pedido ${escapeHtml(marca)} ${escapeHtml(fecha)}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; color: #0f172a; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { margin: 4px 0; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; }
    .total { margin-top: 16px; font-size: 14px; font-weight: 700; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <h1>Pedido de reposición - ${escapeHtml(marca)}</h1>
  <p><strong>Fecha:</strong> ${escapeHtml(fechaVisible)}</p>
  <p><strong>Proveedor (marca):</strong> ${escapeHtml(marca)}</p>
  <table>
    <thead>
      <tr>
        <th>Producto</th>
        <th>Variante</th>
        <th>Stock actual</th>
        <th>Stock deseado</th>
        <th>Faltante</th>
        <th>Cantidad a pedir</th>
      </tr>
    </thead>
    <tbody>${filas}</tbody>
  </table>
  <p class="total">Total unidades: ${total}</p>
</body>
</html>`;

  const ventana = window.open("", "_blank", "width=900,height=700");
  if (!ventana) {
    toast.error("No se pudo abrir la ventana de impresión. Permití ventanas emergentes e intentá de nuevo.");
    return;
  }
  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
  ventana.focus();
  ventana.print();
}

async function copiarTexto(texto: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success("Pedido copiado para WhatsApp.");
      return;
    } catch {
      // fallback below
    }
  }

  const area = document.createElement("textarea");
  area.value = texto;
  area.setAttribute("readonly", "true");
  area.style.position = "fixed";
  area.style.left = "-9999px";
  document.body.appendChild(area);
  area.select();
  const copiado = document.execCommand("copy");
  document.body.removeChild(area);
  if (!copiado) {
    throw new Error("copy-failed");
  }
  toast.success("Pedido copiado para WhatsApp.");
}

export default function ReposicionPage() {
  const [filtrosBorrador, setFiltrosBorrador] = useState<Filtros>(FILTROS_INICIALES);
  const [filtrosAplicados, setFiltrosAplicados] = useState<Filtros>(FILTROS_INICIALES);
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<ReposicionItem[]>([]);
  const [meta, setMeta] = useState<Paginacion>({ total: 0, limit: LIMITE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [exportando, setExportando] = useState(false);
  const [orderQuantities, setOrderQuantities] = useState<Record<string, string>>({});
  const [orderBrand, setOrderBrand] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await listarReposicion({
          marca: filtrosAplicados.marca.trim() || undefined,
          categoria: filtrosAplicados.categoria || undefined,
          limit: LIMITE,
          offset,
        });
        if (!active) return;
        setItems(result.data);
        setMeta(result.meta);
        setOrderQuantities(
          Object.fromEntries(result.data.map((item) => [item.varianteId, cantidadInicial(item.faltante)])),
        );
        setError(null);
      } catch (err) {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "No se pudo cargar la reposición.";
        setError(message);
        setItems([]);
        setMeta({ total: 0, limit: LIMITE, offset });
        setOrderQuantities({});
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [filtrosAplicados, offset, reloadTick]);

  const grupos = useMemo(() => {
    const resultado: { marca: string; items: ReposicionItem[] }[] = [];
    for (const item of items) {
      const marca = nombreGrupoMarca(item.marca);
      const ultimo = resultado[resultado.length - 1];
      if (!ultimo || ultimo.marca !== marca) {
        resultado.push({ marca, items: [item] });
      } else {
        ultimo.items.push(item);
      }
    }
    return resultado;
  }, [items]);

  function lineasPedido(marca: string): LineaPedido[] {
    const grupo = grupos.find((item) => item.marca === marca);
    if (!grupo) return [];
    return grupo.items
      .map((item) => ({ ...item, cantidadPedida: parseCantidadPedido(orderQuantities[item.varianteId]) }))
      .filter((item) => item.cantidadPedida > 0);
  }

  function handleBuscar(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setOrderBrand(null);
    setLoading(true);
    setError(null);
    setOffset(0);
    setFiltrosAplicados({ ...filtrosBorrador });
  }

  function handleLimpiar(): void {
    setFiltrosBorrador(FILTROS_INICIALES);
    setFiltrosAplicados(FILTROS_INICIALES);
    setOffset(0);
    setOrderBrand(null);
    setLoading(true);
    setError(null);
  }

  function refrescar(): void {
    setOrderBrand(null);
    setLoading(true);
    setError(null);
    setReloadTick((n) => n + 1);
  }

  async function handleExportar(): Promise<void> {
    setExportando(true);
    try {
      toast.success("Preparando exportación CSV...");
      await descargarReposicionCsv({
        marca: filtrosAplicados.marca.trim() || undefined,
        categoria: filtrosAplicados.categoria || undefined,
      });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo exportar la reposición.";
      toast.error(message);
    } finally {
      setExportando(false);
    }
  }

  function handleCantidadChange(varianteId: string, value: string): void {
    if (value === "" || /^\d+$/.test(value)) {
      setOrderQuantities((prev) => ({ ...prev, [varianteId]: value }));
    }
  }

  async function handleCopiarPedido(marca: string, lineas: LineaPedido[]): Promise<void> {
    const fecha = fechaNegocioArgentina();
    const texto = construirTextoPedido(marca, fecha, lineas);
    try {
      await copiarTexto(texto);
    } catch {
      toast.error("No se pudo copiar el pedido.");
    }
  }

  function handleImprimirPedido(marca: string, lineas: LineaPedido[]): void {
    imprimirPedido(marca, fechaNegocioArgentina(), lineas);
  }

  function handleDescargarCsvPedido(marca: string, lineas: LineaPedido[]): void {
    const fecha = fechaNegocioArgentina();
    const csv = construirCsvPedido(marca, lineas);
    const nombreArchivo = `pedido-${slugMarca(marca)}-${fecha}.csv`;
    descargarBlob(nombreArchivo, csv, "text/csv;charset=utf-8");
    toast.success("CSV del pedido generado.");
  }

  const puedeAnterior = offset > 0;
  const puedeSiguiente = offset + items.length < meta.total;
  const hayFiltrosActivos = filtrosAplicados.marca.trim().length > 0 || filtrosAplicados.categoria !== "";
  const lineasPedidoAbierto = orderBrand ? lineasPedido(orderBrand) : [];
  const fechaPedidoAbierto = orderBrand ? fechaNegocioArgentina() : "";
  const totalPedidoAbierto = lineasPedidoAbierto.reduce((acum, linea) => acum + linea.cantidadPedida, 0);

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Reposición</h1>
            <p className="mt-1 text-sm text-slate-600">
              Revisá qué productos necesitan reposición. El faltante se calcula así:{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-900">faltante = max(0, deseado - actual)</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleExportar()}
            disabled={exportando || items.length === 0 || loading}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {exportando ? "Exportando..." : "Exportar CSV"}
          </button>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-4">
            <form className="flex flex-col gap-3 lg:flex-row lg:items-end" onSubmit={handleBuscar}>
              <div className="min-w-0 flex-1">
                <label htmlFor="reposicion-marca" className="block text-sm font-medium text-slate-700">
                  Marca
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="reposicion-marca"
                    type="search"
                    value={filtrosBorrador.marca}
                    onChange={(e) => setFiltrosBorrador((prev) => ({ ...prev, marca: e.target.value }))}
                    className="block w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    placeholder="Filtrar por marca"
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>Buscar</span>
                  </button>
                </div>
              </div>

              <div className="w-full lg:w-52">
                <label htmlFor="reposicion-categoria" className="block text-sm font-medium text-slate-700">
                  Categoría
                </label>
                <select
                  id="reposicion-categoria"
                  value={filtrosBorrador.categoria}
                  onChange={(e) => setFiltrosBorrador((prev) => ({ ...prev, categoria: e.target.value as "" | CategoriaProducto }))}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="">Todas</option>
                  {CATEGORIAS_PRODUCTO.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </div>

              <div className="pb-2 lg:pb-0">
                <button
                  type="button"
                  onClick={handleLimpiar}
                  className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  Limpiar
                </button>
              </div>
            </form>
          </div>

          {loading ? (
            <div className="p-6">
              <p className="text-sm text-slate-600" role="status" aria-live="polite">Cargando reposición...</p>
            </div>
          ) : error ? (
            <div className="p-6">
              <p className="text-sm text-red-700" role="alert">{error}</p>
              <button
                type="button"
                onClick={refrescar}
                className="mt-3 inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                Reintentar
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <p className="text-sm text-slate-700">
                {hayFiltrosActivos ? "No hay faltantes con estos filtros." : "No hay faltantes con estos filtros."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {grupos.map((grupo) => {
                const cantidadLineasPedido = grupo.items.reduce((acum, item) => {
                  return acum + (parseCantidadPedido(orderQuantities[item.varianteId]) > 0 ? 1 : 0);
                }, 0);
                return (
                  <section key={grupo.marca} className="p-4">
                    <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">{grupo.marca}</h2>
                      <button
                        type="button"
                        onClick={() => setOrderBrand(grupo.marca)}
                        disabled={cantidadLineasPedido === 0}
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Generar pedido
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                        <thead className="bg-slate-50">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Producto</th>
                            <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Variante</th>
                            <th scope="col" className="px-4 py-3 font-semibold text-slate-700">SKU</th>
                            <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Stock actual</th>
                            <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Stock deseado</th>
                            <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Faltante</th>
                            <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Cantidad a pedir</th>
                            <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {grupo.items.map((item) => (
                            <tr key={item.varianteId} className="hover:bg-slate-50">
                              <td className="px-4 py-3 text-slate-900">{item.producto}</td>
                              <td className="px-4 py-3 text-slate-700">{etiquetaVariante(item)}</td>
                              <td className="px-4 py-3 text-slate-700">{item.sku ?? "—"}</td>
                              <td className="px-4 py-3 text-slate-700">{formatearCantidad(item.stockActual)}</td>
                              <td className="px-4 py-3 text-slate-700">{formatearCantidad(item.stockDeseado)}</td>
                              <td className="px-4 py-3 font-medium text-amber-700">{formatearCantidad(item.faltante)}</td>
                              <td className="px-4 py-3">
                                <label className="sr-only" htmlFor={`cantidad-pedir-${item.varianteId}`}>
                                  Cantidad a pedir para {nombreProductoLinea(item)}
                                </label>
                                <input
                                  id={`cantidad-pedir-${item.varianteId}`}
                                  type="number"
                                  min={0}
                                  step={1}
                                  inputMode="numeric"
                                  value={orderQuantities[item.varianteId] ?? cantidadInicial(item.faltante)}
                                  onChange={(e) => handleCantidadChange(item.varianteId, e.target.value)}
                                  className="block w-24 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                                />
                              </td>
                              <td className="px-4 py-3">
                                <Link
                                  href={`/stock/movimiento?varianteId=${item.varianteId}`}
                                  className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                                >
                                  Movimiento
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {!loading && !error ? (
            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-600">{rangoTexto(meta, items.length)}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOrderBrand(null);
                    setLoading(true);
                    setError(null);
                    setOffset((prev) => Math.max(0, prev - LIMITE));
                  }}
                  disabled={!puedeAnterior}
                  className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrderBrand(null);
                    setLoading(true);
                    setError(null);
                    setOffset((prev) => prev + LIMITE);
                  }}
                  disabled={!puedeSiguiente}
                  className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Siguiente
                </button>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <Dialog.Root open={orderBrand !== null} onOpenChange={(open) => { if (!open) setOrderBrand(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-slate-900/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-lg focus:outline-none">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Dialog.Title className="text-lg font-semibold text-slate-900">
                  Pedido de reposición{orderBrand ? ` - ${orderBrand}` : ""}
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-slate-600">
                  Revisá las cantidades a pedir. Este pedido se calcula en el navegador y no se guarda.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="inline-flex rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  aria-label="Cerrar"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>

            {orderBrand ? (
              <div className="mt-5 space-y-4">
                <div className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 sm:grid-cols-3">
                  <p><span className="font-medium text-slate-900">Proveedor (marca):</span> {orderBrand}</p>
                  <p><span className="font-medium text-slate-900">Fecha:</span> {formatearFecha(fechaPedidoAbierto)}</p>
                  <p><span className="font-medium text-slate-900">Total unidades:</span> {totalPedidoAbierto}</p>
                </div>

                {lineasPedidoAbierto.length === 0 ? (
                  <p className="text-sm text-slate-700">
                    No hay líneas con cantidad a pedir mayor a 0 para esta marca.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Producto</th>
                          <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Variante</th>
                          <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Stock actual</th>
                          <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Stock deseado</th>
                          <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Faltante</th>
                          <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Cantidad a pedir</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {lineasPedidoAbierto.map((linea) => (
                          <tr key={linea.varianteId}>
                            <td className="px-4 py-3 text-slate-900">{linea.producto}</td>
                            <td className="px-4 py-3 text-slate-700">{etiquetaVariante(linea)}</td>
                            <td className="px-4 py-3 text-slate-700">{formatearCantidad(linea.stockActual)}</td>
                            <td className="px-4 py-3 text-slate-700">{formatearCantidad(linea.stockDeseado)}</td>
                            <td className="px-4 py-3 text-slate-700">{formatearCantidad(linea.faltante)}</td>
                            <td className="px-4 py-3 font-medium text-slate-900">{linea.cantidadPedida}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => void handleCopiarPedido(orderBrand, lineasPedidoAbierto)}
                    disabled={lineasPedidoAbierto.length === 0}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copiar para WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => handleImprimirPedido(orderBrand, lineasPedidoAbierto)}
                    disabled={lineasPedidoAbierto.length === 0}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    Imprimir
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDescargarCsvPedido(orderBrand, lineasPedidoAbierto)}
                    disabled={lineasPedidoAbierto.length === 0}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Descargar CSV del pedido
                  </button>
                </div>
              </div>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}
