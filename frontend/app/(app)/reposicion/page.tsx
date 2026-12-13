"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../services/api";
import { formatearCantidad } from "../../services/format";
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
        setError(null);
      } catch (err) {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "No se pudo cargar la reposición.";
        setError(message);
        setItems([]);
        setMeta({ total: 0, limit: LIMITE, offset });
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

  function handleBuscar(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setOffset(0);
    setFiltrosAplicados({ ...filtrosBorrador });
  }

  function handleLimpiar(): void {
    setFiltrosBorrador(FILTROS_INICIALES);
    setFiltrosAplicados(FILTROS_INICIALES);
    setOffset(0);
    setLoading(true);
    setError(null);
  }

  function refrescar(): void {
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

  const puedeAnterior = offset > 0;
  const puedeSiguiente = offset + items.length < meta.total;
  const hayFiltrosActivos = filtrosAplicados.marca.trim().length > 0 || filtrosAplicados.categoria !== "";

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
              {grupos.map((grupo) => (
                <section key={grupo.marca} className="p-4">
                  <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-600">{grupo.marca}</h2>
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
              ))}
            </div>
          )}

          {!loading && !error ? (
            <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-600">{rangoTexto(meta, items.length)}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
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
    </main>
  );
}
