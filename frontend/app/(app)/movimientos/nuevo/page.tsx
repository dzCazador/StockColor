"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function NuevoMovimientoContent() {
  const searchParams = useSearchParams();
  const clienteId = searchParams.get("clienteId");

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6">
          <Link
            href={clienteId ? `/clientas/detalle?id=${encodeURIComponent(clienteId)}` : "/clientas"}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400 rounded"
          >
            ← Volver
          </Link>
          <h1 className="mt-3 text-2xl font-semibold text-slate-900">Nuevo movimiento</h1>
          <p className="mt-1 text-sm text-slate-600">
            {clienteId
              ? `Vas a registrar un movimiento para la clienta ${clienteId}.`
              : "Seleccioná una clienta para registrar un movimiento."}
          </p>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-700">El formulario de movimientos se va a habilitar en una próxima fase.</p>
        </section>
      </div>
    </main>
  );
}

export default function NuevoMovimientoPage() {
  return (
    <Suspense fallback={<main className="p-6"><p className="text-sm text-slate-600">Cargando...</p></main>}>
      <NuevoMovimientoContent />
    </Suspense>
  );
}
