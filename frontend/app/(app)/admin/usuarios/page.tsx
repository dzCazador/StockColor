export default function UsuariosPage() {
  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Usuarios</h1>
          <p className="mt-1 text-sm text-slate-600">
            Administrá los usuarios que pueden acceder al sistema.
          </p>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm text-slate-700">Todavía no hay usuarios para mostrar.</p>
        </section>
      </div>
    </main>
  );
}
