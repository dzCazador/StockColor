export default function AyudaPage() {
  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Ayuda</h1>
          <p className="mt-1 text-sm text-slate-600">
            Una guía rápida para entender los conceptos principales de StockColor.
          </p>
        </header>

        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">¿Qué es una cuenta corriente?</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              La cuenta corriente registra los movimientos de cada clienta: lo que debe y lo que fue pagando.
              Cada movimiento actualiza el saldo para que siempre sepas cómo está la cuenta.
            </p>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">¿Cómo se lee el saldo?</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              El saldo se interpreta así:
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-sm text-slate-700">
              <li>
                <strong className="text-slate-900">Saldo positivo</strong>: la clienta debe ese monto.
              </li>
              <li>
                <strong className="text-slate-900">Saldo negativo</strong>: la clienta tiene saldo a favor.
              </li>
              <li>
                <strong className="text-slate-900">Saldo en cero</strong>: la cuenta está al día.
              </li>
            </ul>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">Stock deseado</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              El stock deseado es la cantidad que querés tener disponible de cada variante. Cuando el stock actual
              queda por debajo de ese valor, aparece faltante para reponer. El cálculo es simple:{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-900">
                faltante = max(0, deseado - actual)
              </code>
              .
            </p>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">Roles</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              El acceso al sistema se organiza por roles:
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-6 text-sm text-slate-700">
              <li>
                <strong className="text-slate-900">ADMIN</strong>: puede ver y gestionar todas las secciones del sistema.
              </li>
              <li>
                <strong className="text-slate-900">CONSULTA</strong> (próximamente): acceso de solo lectura para revisar información sin modificarla.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
