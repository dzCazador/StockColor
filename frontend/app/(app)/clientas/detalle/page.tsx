"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function ClientaDetalleContent() {
  const searchParams = useSearchParams();
  const clientaId = searchParams.get("id");

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <Link
            href="/clientas"
            className="text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400 rounded"
          >
            ← Volver a clientas
          </Link>
          <h1 className="mt-3 text-2xl font-semibold text-slate-900">Detalle de clienta</h1>
          <p className="mt-1 text-sm text-slate-600">
            {clientaId ? `Clienta seleccionada: ${clientaId}` : "No se seleccionó ninguna clienta."}
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">Cuenta corriente</h2>
            <p className="mt-1 text-sm text-slate-600">
              Movimientos y saldo de la clienta.
            </p>
            <div className="mt-4 rounded-md border border-dashed border-slate-300 p-4">
              <p className="text-sm text-slate-700">Todavía no hay movimientos para mostrar.</p>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">Comprobantes</h2>
            <p className="mt-1 text-sm text-slate-600">
              Comprobantes asociados a esta clienta.
            </p>
            <div className="mt-4 rounded-md border border-dashed border-slate-300 p-4">
              <p className="text-sm text-slate-700">Todavía no hay comprobantes para mostrar.</p>
            </div>
          </section>
        </div>

        <p className="mt-6 text-sm text-slate-500">La implementación de datos llega en la próxima fase.</p>
      </div>
    </main>
  );
}

export default function ClientaDetallePage() {
  return (
    <Suspense fallback={<main className="p-6"><p className="text-sm text-slate-600">Cargando...</p></main>}>
      <ClientaDetalleContent />
    </Suspense>
  );
}
