export default function StockPage() {
  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Stock</h1>
          <p className="mt-1 text-sm text-slate-600">
            Controlá el stock actual, el stock deseado y el faltante de cada producto.
          </p>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-700">Todavía no hay productos cargados.</p>
        </section>
      </div>
    </main>
  );
}
