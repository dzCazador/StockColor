export default function ReposicionPage() {
  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Reposición</h1>
            <p className="mt-1 text-sm text-slate-600">
              Revisá qué productos necesitan reposición. El faltante se calcula así:{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-900">
                faltante = max(0, deseado - actual)
              </code>
              .
            </p>
          </div>
          <button
            type="button"
            disabled
            className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
            title="La exportación a CSV se va a habilitar en una próxima fase"
          >
            Exportar CSV
          </button>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-700">Todavía no hay datos de reposición para mostrar.</p>
        </section>
      </div>
    </main>
  );
}
