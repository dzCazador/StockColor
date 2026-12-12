"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function StockDetalleContent() {
  const searchParams = useSearchParams();
  const productoId = searchParams.get("id");

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <Link
            href="/stock"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400 rounded"
          >
            ← Volver a stock
          </Link>
          <h1 className="mt-3 text-2xl font-semibold text-slate-900">Detalle de producto</h1>
          <p className="mt-1 text-sm text-slate-600">
            {productoId ? `Producto seleccionado: ${productoId}` : "No se seleccionó ningún producto."}
          </p>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Variantes</h2>
          <p className="mt-1 text-sm text-slate-600">
            Acá vas a ver las variantes del producto con su stock actual y deseado.
          </p>
          <div className="mt-4 rounded-md border border-dashed border-slate-300 p-4">
            <p className="text-sm text-slate-700">Todavía no hay variantes para mostrar.</p>
          </div>
        </section>

        <p className="mt-6 text-sm text-slate-500">La implementación de datos llega en la próxima fase.</p>
      </div>
    </main>
  );
}

export default function StockDetallePage() {
  return (
    <Suspense fallback={<main className="p-6"><p className="text-sm text-slate-600">Cargando...</p></main>}>
      <StockDetalleContent />
    </Suspense>
  );
}
