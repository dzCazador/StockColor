"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../../services/api";
import { esIdValido, obtenerClienta, type ClientaDetalle } from "../../../services/clientas";
import { crearComprobante } from "../../../services/comprobantes";
import { listarProductos, type Producto } from "../../../services/stock";
import { formatearMoneda } from "../../../services/format";

function parseClienteId(value: string | null): string | null {
  return esIdValido(value) ? value.trim() : null;
}

function fechaHoyLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

type VarianteOpcion = {
  varianteId: string;
  label: string;
  sku: string;
  precio: string;
  stockActual: number;
};

type Linea = {
  key: string;
  varianteId: string;
  busqueda: string;
  cantidad: string;
  valorUnitario: string;
};

function flattenVariantes(productos: Producto[]): VarianteOpcion[] {
  const opciones: VarianteOpcion[] = [];
  for (const p of productos) {
    for (const v of p.variantes) {
      if (!v.activo || !p.activo) continue;
      const partes = [p.nombre];
      if (v.color) partes.push(v.color);
      if (v.volumen !== null) partes.push(`${v.volumen} vol`);
      opciones.push({
        varianteId: v.id,
        label: partes.join(" "),
        sku: v.sku ?? "",
        precio: p.precio,
        stockActual: v.stockActual,
      });
    }
  }
  return opciones.sort((a, b) => a.label.localeCompare(b.label, "es"));
}

function nuevaLinea(): Linea {
  return { key: crypto.randomUUID(), varianteId: "", busqueda: "", cantidad: "1", valorUnitario: "" };
}

function filtrarOpciones(opciones: VarianteOpcion[], busqueda: string): VarianteOpcion[] {
  const q = busqueda.trim().toLowerCase();
  if (!q) return opciones;
  return opciones.filter((o) => o.label.toLowerCase().includes(q) || o.sku.toLowerCase().includes(q));
}

function textoOpcion(o: VarianteOpcion): string {
  return `${o.sku ? `${o.sku} — ` : ""}${o.label}`;
}

function NuevoRemitoContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const clienteId = parseClienteId(searchParams.get("clienteId"));

  const [clienta, setClienta] = useState<ClientaDetalle | null>(null);
  const [clientaLoading, setClientaLoading] = useState(clienteId !== null);
  const [clientaError, setClientaError] = useState<string | null>(null);
  const [opciones, setOpciones] = useState<VarianteOpcion[]>([]);
  const [productosError, setProductosError] = useState<string | null>(null);
  const [lineaAbierta, setLineaAbierta] = useState<string | null>(null);

  const [fecha, setFecha] = useState<string>(() => fechaHoyLocal());
  const [numero, setNumero] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([nuevaLinea()]);
  const [saving, setSaving] = useState(false);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);

  useEffect(() => {
    if (clienteId === null) return;
    let active = true;
    void (async () => {
      try {
        const data = await obtenerClienta(clienteId);
        if (!active) return;
        setClienta(data);
      } catch (err) {
        if (!active) return;
        setClientaError(err instanceof ApiError ? err.message : "No se pudo cargar la clienta.");
      } finally {
        if (active) setClientaLoading(false);
      }
    })();
    return () => { active = false; };
  }, [clienteId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await listarProductos({ activo: true, limit: 100, offset: 0 });
        if (!active) return;
        setOpciones(flattenVariantes(res.data));
      } catch (err) {
        if (!active) return;
        const msg = err instanceof ApiError ? err.message : "No se pudieron cargar los productos.";
        setProductosError(msg);
      }
    })();
    return () => { active = false; };
  }, []);

  const total = useMemo(() => {
    return lineas.reduce((acc, l) => {
      const cant = Number(l.cantidad);
      const precio = Number(l.valorUnitario);
      if (!Number.isFinite(cant) || !Number.isFinite(precio)) return acc;
      return acc + cant * precio;
    }, 0);
  }, [lineas]);

  function actualizarLinea(key: string, patch: Partial<Linea>) {
    setLineas((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function seleccionarVariante(key: string, opcion: VarianteOpcion) {
    actualizarLinea(key, { varianteId: opcion.varianteId, busqueda: textoOpcion(opcion), valorUnitario: opcion.precio });
    setLineaAbierta(null);
  }

  function onBusquedaChange(key: string, valor: string) {
    const filtradas = filtrarOpciones(opciones, valor);
    setLineaAbierta(key);
    if (filtradas.length === 1) {
      const unica = filtradas[0];
      actualizarLinea(key, { busqueda: valor, varianteId: unica.varianteId, valorUnitario: unica.precio });
      return;
    }
    setLineas((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const seleccionada = opciones.find((o) => o.varianteId === l.varianteId);
        const sigueCoincidiendo =
          seleccionada !== undefined &&
          (textoOpcion(seleccionada).toLowerCase() === valor.trim().toLowerCase() ||
            seleccionada.label.toLowerCase().includes(valor.trim().toLowerCase()) ||
            seleccionada.sku.toLowerCase().includes(valor.trim().toLowerCase()));
        return { ...l, busqueda: valor, ...(sigueCoincidiendo ? {} : { varianteId: "", valorUnitario: "" }) };
      }),
    );
  }

  function agregarLinea() {
    setLineas((prev) => [...prev, nuevaLinea()]);
  }

  function quitarLinea(key: string) {
    setLineas((prev) => (prev.length === 1 ? prev : prev.filter((l) => l.key !== key)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorGeneral(null);
    if (!clienteId) { setErrorGeneral("Falta la clienta."); return; }
    const items = [];
    for (const l of lineas) {
      if (!l.varianteId) { setErrorGeneral("Seleccioná un producto en todas las líneas."); return; }
      const cantidad = Number(l.cantidad);
      const valorUnitario = Number(l.valorUnitario);
      if (!Number.isInteger(cantidad) || cantidad <= 0) { setErrorGeneral("La cantidad debe ser un entero mayor a 0."); return; }
      if (!Number.isFinite(valorUnitario) || valorUnitario <= 0) { setErrorGeneral("El precio debe ser mayor a 0."); return; }
      items.push({ varianteId: l.varianteId, cantidad, valorUnitario });
    }
    if (items.length === 0) { setErrorGeneral("Agregá al menos un producto."); return; }

    setSaving(true);
    try {
      const res = await crearComprobante(clienteId, {
        fecha: fecha || undefined,
        numero: numero.trim() || undefined,
        descripcion: descripcion.trim() || undefined,
        items,
      });
      toast.success(`Remito guardado. Saldo actual: ${formatearMoneda(res.saldo)}`);
      router.push(`/comprobantes/detalle?id=${res.comprobante.id}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "No se pudo guardar el remito.";
      setErrorGeneral(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  if (clienteId === null) {
    return (
      <main className="p-4 md:p-6"><div className="mx-auto max-w-4xl">
        <p className="text-sm text-red-700">Falta el id de la clienta.</p>
        <Link href="/clientas" className="text-sm underline">Volver a clientas</Link>
      </div></main>
    );
  }

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-5xl">
        <Link href={`/clientas/detalle?id=${clienteId}`} className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> Volver a la clienta
        </Link>

        <header className="mt-4 mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Nuevo remito</h1>
          <p className="mt-1 text-sm text-slate-600">
            {clientaLoading ? "Cargando clienta..." : clienta ? `Clienta: ${clienta.nombre}` : clientaError ?? ""}
          </p>
        </header>

        {productosError ? <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{productosError}</p> : null}
        {errorGeneral ? <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorGeneral}</p> : null}

        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Fecha</span>
                <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Número (opcional)</span>
                <input type="text" value={numero} onChange={(e) => setNumero(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="0001-00001234" />
              </label>
              <label className="block sm:col-span-1">
                <span className="text-sm font-medium text-slate-700">Descripción (opcional)</span>
                <input type="text" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Coloración, productos..." />
              </label>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 p-4">
              <div>
                <h2 className="text-base font-medium text-slate-900">Productos</h2>
                <p className="text-xs text-slate-500">Escribí SKU o nombre para buscar; si hay una sola coincidencia se selecciona sola.</p>
              </div>
              <button type="button" onClick={agregarLinea} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                <Plus className="h-4 w-4" /> Agregar línea
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 font-semibold text-slate-700">Producto / variante</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Cantidad</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Precio unit.</th>
                    <th className="px-4 py-3 font-semibold text-slate-700">Subtotal</th>
                    <th className="px-4 py-3 font-semibold text-slate-700"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {lineas.map((linea) => {
                    const cant = Number(linea.cantidad);
                    const precio = Number(linea.valorUnitario);
                    const subtotal = Number.isFinite(cant) && Number.isFinite(precio) ? cant * precio : 0;
                    const filtradas = filtrarOpciones(opciones, linea.busqueda);
                    const seleccionada = opciones.find((o) => o.varianteId === linea.varianteId);
                    const mostrarLista = lineaAbierta === linea.key && linea.busqueda.trim().length > 0 && !seleccionada;
                    return (
                      <tr key={linea.key}>
                        <td className="px-4 py-3 align-top">
                          <div className="relative min-w-[280px]">
                            <input
                              type="text"
                              value={linea.busqueda}
                              onChange={(e) => onBusquedaChange(linea.key, e.target.value)}
                              onFocus={() => setLineaAbierta(linea.key)}
                              onBlur={() => window.setTimeout(() => setLineaAbierta((k) => (k === linea.key ? null : k)), 120)}
                              placeholder="Buscar por SKU o nombre..."
                              className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                              autoComplete="off"
                            />
                            {mostrarLista ? (
                              <div className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
                                {filtradas.length === 0 ? (
                                  <div className="px-3 py-2 text-sm text-slate-500">Sin coincidencias</div>
                                ) : (
                                  filtradas.slice(0, 30).map((o) => (
                                    <button
                                      key={o.varianteId}
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => seleccionarVariante(linea.key, o)}
                                      className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-100"
                                    >
                                      <span className="font-medium text-slate-900">{o.sku ? `${o.sku} — ` : ""}{o.label}</span>
                                      <span className="ml-2 text-slate-500">(stock: {o.stockActual})</span>
                                    </button>
                                  ))
                                )}
                              </div>
                            ) : null}
                          </div>
                          {seleccionada ? <p className="mt-1 text-xs text-slate-500">Stock disponible: {seleccionada.stockActual}</p> : null}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <input type="number" min={1} step={1} value={linea.cantidad} onChange={(e) => actualizarLinea(linea.key, { cantidad: e.target.value })} className="block w-24 rounded-md border border-slate-300 px-3 py-2 text-sm" />
                        </td>
                        <td className="px-4 py-3 align-top">
                          <input type="number" min={0} step="0.01" value={linea.valorUnitario} onChange={(e) => actualizarLinea(linea.key, { valorUnitario: e.target.value })} className="block w-32 rounded-md border border-slate-300 px-3 py-2 text-sm" />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-700 align-top">{formatearMoneda(subtotal)}</td>
                        <td className="px-4 py-3 align-top">
                          <button type="button" onClick={() => quitarLinea(linea.key)} className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-red-700" aria-label="Quitar línea">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-end gap-4 border-t border-slate-200 px-4 py-4">
              <span className="text-sm text-slate-600">Total</span>
              <span className="text-xl font-semibold text-slate-900">{formatearMoneda(total)}</span>
            </div>
          </section>

          <div className="flex items-center justify-end gap-3">
            <Link href={`/clientas/detalle?id=${clienteId}`} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Cancelar</Link>
            <button type="submit" disabled={saving || clientaLoading} className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60">
              {saving ? "Guardando..." : "Guardar remito"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export default function NuevoRemitoPage() {
  return (
    <Suspense fallback={<main className="p-4 md:p-6"><p className="text-sm text-slate-600">Cargando...</p></main>}>
      <NuevoRemitoContent />
    </Suspense>
  );
}
