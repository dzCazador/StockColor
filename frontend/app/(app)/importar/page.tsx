export default function ImportarPage() {
  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Importar</h1>
          <p className="mt-1 text-sm text-slate-600">
            Desde acá vas a poder importar datos desde un archivo Excel. La importación se va a habilitar en una fase posterior.
          </p>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-700">La carga de archivos todavía no está disponible.</p>
        </section>
      </div>
    </main>
  );
}
