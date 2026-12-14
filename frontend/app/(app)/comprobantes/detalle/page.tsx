"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { ApiError } from "../../../services/api";
import { esIdValido } from "../../../services/clientas";
import { obtenerComprobante, type Comprobante } from "../../../services/comprobantes";
import { formatearFecha, formatearMoneda } from "../../../services/format";

function parseId(value: string | null): string | null {
  return esIdValido(value) ? value.trim() : null;
}

function DetalleComprobanteContent() {
  const searchParams = useSearchParams();
  const id = parseId(searchParams.get("id"));
  const [data, setData] = useState<Comprobante | null>(null);
  const [loading, setLoading] = useState(id !== null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id === null) return;
    let active = true;
    void (async () => {
      try {
        const r = await obtenerComprobante(id);
        if (!active) return;
        setData(r);
      } catch (err) {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "No se pudo cargar el comprobante.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [id]);

  if (id === null) {
    return <main className="p-4 md:p-6"><p className="text-sm text-red-700">Falta el id del comprobante.</p></main>;
  }

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-4 flex items-center justify-between gap-4 print:hidden">
          <Link href={data ? `/clientas/detalle?id=${data.clienteId}` : "/clientas"} className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" /> Volver
          </Link>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
            <Printer className="h-4 w-4" /> Imprimir
          </button>
        </div>

        {loading ? <p className="text-sm text-slate-600">Cargando...</p> : null}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}

        {data ? (
          <section className="rounded-lg border border-slate-200 bg-white p-6 print:border-0 print:p-0">
            <header className="mb-6 border-b border-slate-200 pb-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">StockColor</p>
              <h1 className="mt-1 text-2xl font-semibold text-slate-900">Comprobante de compra</h1>
              <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                <p><span className="font-medium">Clienta:</span> {data.cliente?.nombre ?? data.clienteId}</p>
                <p><span className="font-medium">Fecha:</span> {formatearFecha(data.fecha)}</p>
                <p><span className="font-medium">Número:</span> {data.numero ?? "—"}</p>
                <p><span className="font-medium">Estado:</span> {data.estado}</p>
              </div>
              {data.descripcion ? <p className="mt-2 text-sm text-slate-700"><span className="font-medium">Descripción:</span> {data.descripcion}</p> : null}
            </header>

            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead>
                <tr>
                  <th className="py-2 pr-4 font-semibold text-slate-700">Producto</th>
                  <th className="py-2 pr-4 font-semibold text-slate-700">Cantidad</th>
                  <th className="py-2 pr-4 font-semibold text-slate-700">Precio</th>
                  <th className="py-2 font-semibold text-slate-700">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-4 text-slate-900">{item.descripcion}</td>
                    <td className="py-2 pr-4 text-slate-700">{Number(item.cantidad)}</td>
                    <td className="py-2 pr-4 text-slate-700">{formatearMoneda(item.valorUnitario)}</td>
                    <td className="py-2 text-slate-700">{formatearMoneda(item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-6 flex justify-end border-t border-slate-200 pt-4">
              <p className="text-lg font-semibold text-slate-900">Total: {formatearMoneda(data.total)}</p>
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}

export default function DetalleComprobantePage() {
  return (
    <Suspense fallback={<main className="p-4 md:p-6"><p className="text-sm text-slate-600">Cargando...</p></main>}>
      <DetalleComprobanteContent />
    </Suspense>
  );
}
