"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function StockMovimientoContent() {
  const searchParams = useSearchParams();
  const varianteId = searchParams.get("varianteId");

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6">
          <Link
            href="/stock"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400 rounded"
          >
            ← Volver a stock
          </Link>
          <h1 className="mt-3 text-2xl font-semibold text-slate-900">Movimiento de stock</h1>
          <p className="mt-1 text-sm text-slate-600">
            {varianteId
              ? `Vas a registrar un movimiento para la variante ${varianteId}.`
              : "Seleccioná una variante para registrar un movimiento."}
          </p>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-700">El formulario de movimientos de stock se va a habilitar en una próxima fase.</p>
        </section>
      </div>
    </main>
  );
}

export default function StockMovimientoPage() {
  return (
    <Suspense fallback={<main className="p-6"><p className="text-sm text-slate-600">Cargando...</p></main>}>
      <StockMovimientoContent />
    </Suspense>
  );
}
