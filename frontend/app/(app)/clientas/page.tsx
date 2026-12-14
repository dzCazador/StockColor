"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { AlertTriangle, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../services/api";
import { crearClienta, listarClientas, type ClientaListItem, type Paginacion } from "../../services/clientas";
import { esSaldoAFavor, etiquetaDias, formatearFecha, formatearMoneda } from "../../services/format";
import { useAuth } from "../../providers/auth-provider";

type EstadoFiltro = "activas" | "inactivas" | "todas";

const LIMITE = 20;

function rangoTexto(meta: Paginacion, cantidad: number): string {
  if (meta.total === 0 || cantidad === 0) return "Mostrando 0 de 0";
  const desde = meta.offset + 1;
  const hasta = meta.offset + cantidad;
  return `Mostrando ${desde}–${hasta} de ${meta.total}`;
}

function activoParam(estado: EstadoFiltro): boolean | undefined {
  if (estado === "activas") return true;
  if (estado === "inactivas") return false;
  return undefined;
}

type NuevaClientaDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
};

function NuevaClientaDialog({ open, onOpenChange, onCreated }: NuevaClientaDialogProps) {
  const [nombre, setNombre] = useState("");
  const [alias, setAlias] = useState("");
  const [telefono, setTelefono] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ nombre?: string }>({});

  function reset(): void {
    setNombre("");
    setAlias("");
    setTelefono("");
    setError(null);
    setFieldErrors({});
  }

  function handleOpenChange(next: boolean): void {
    if (!next) {
      reset();
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nombreLimpio = nombre.trim();
    const aliasLimpio = alias.trim();
    const telefonoLimpio = telefono.trim();

    const nextFieldErrors: { nombre?: string } = {};
    if (!nombreLimpio) {
      nextFieldErrors.nombre = "El nombre es obligatorio.";
    }
    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) return;

    setSaving(true);
    setError(null);
    try {
      await crearClienta({
        nombre: nombreLimpio,
        ...(aliasLimpio ? { alias: aliasLimpio } : {}),
        ...(telefonoLimpio ? { telefono: telefonoLimpio } : {}),
      });
      toast.success("Clienta creada.");
      reset();
      onOpenChange(false);
      onCreated();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo crear la clienta.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-900/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border border-slate-200 bg-white p-6 shadow-lg focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-semibold text-slate-900">Nueva clienta</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-600">
                Cargá los datos básicos para registrar la clienta.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="inline-flex rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <form className="mt-5 space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            {error ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" aria-live="polite">
                {error}
              </p>
            ) : null}

            <div>
              <label htmlFor="clienta-nombre" className="block text-sm font-medium text-slate-700">
                Nombre <span className="text-red-600">*</span>
              </label>
              <input
                id="clienta-nombre"
                name="nombre"
                type="text"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Nombre y apellido"
                autoComplete="off"
                aria-invalid={fieldErrors.nombre ? "true" : "false"}
                aria-describedby={fieldErrors.nombre ? "clienta-nombre-error" : undefined}
              />
              {fieldErrors.nombre ? (
                <p id="clienta-nombre-error" className="mt-1 text-sm text-red-600" aria-live="polite">
                  {fieldErrors.nombre}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="clienta-alias" className="block text-sm font-medium text-slate-700">
                Alias <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <input
                id="clienta-alias"
                name="alias"
                type="text"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Cómo la conocés"
                autoComplete="off"
              />
            </div>

            <div>
              <label htmlFor="clienta-telefono" className="block text-sm font-medium text-slate-700">
                Teléfono <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <input
                id="clienta-telefono"
                name="telefono"
                type="text"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Ej: 11 5555-5555"
                autoComplete="tel"
              />
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <Dialog.Close asChild>
                <button
                  type="button"
                  disabled={saving}
                  className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancelar
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Guardando..." : "Crear clienta"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function ClientasPage() {
  const { rol } = useAuth();
  const isAdmin = rol === "ADMIN";

  const [qDraft, setQDraft] = useState("");
  const [qAplicada, setQAplicada] = useState("");
  const [soloConSaldo, setSoloConSaldo] = useState(false);
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>("activas");
  const [offset, setOffset] = useState(0);

  const [items, setItems] = useState<ClientaListItem[]>([]);
  const [meta, setMeta] = useState<Paginacion>({ total: 0, limit: LIMITE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await listarClientas({
          q: qAplicada || undefined,
          activo: activoParam(estadoFiltro),
          conSaldo: soloConSaldo ? true : undefined,
          limit: LIMITE,
          offset,
        });
        if (!active) return;
        setItems(result.data);
        setMeta(result.meta);
        setError(null);
      } catch (err) {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "No se pudieron cargar las clientas.";
        setError(message);
        setItems([]);
        setMeta({ total: 0, limit: LIMITE, offset });
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [qAplicada, estadoFiltro, soloConSaldo, offset, reloadTick]);

  function handleBuscar(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setOffset(0);
    setQAplicada(qDraft.trim());
    setReloadTick((n) => n + 1);
  }

  function handleEstadoChange(value: string): void {
    if (value === "activas" || value === "inactivas" || value === "todas") {
      setLoading(true);
      setError(null);
      setEstadoFiltro(value);
      setOffset(0);
    }
  }

  function handleSoloConSaldoChange(checked: boolean): void {
    setLoading(true);
    setError(null);
    setSoloConSaldo(checked);
    setOffset(0);
  }

  function handleRetry(): void {
    setLoading(true);
    setError(null);
    setReloadTick((n) => n + 1);
  }

  function handleCreated(): void {
    setLoading(true);
    setError(null);
    setOffset(0);
    setReloadTick((n) => n + 1);
  }

  function handlePaginaAnterior(): void {
    setLoading(true);
    setError(null);
    setOffset((prev) => Math.max(0, prev - LIMITE));
  }

  function handlePaginaSiguiente(): void {
    setLoading(true);
    setError(null);
    setOffset((prev) => prev + LIMITE);
  }

  const hayFiltrosActivos = qAplicada.length > 0 || soloConSaldo || estadoFiltro !== "activas";
  const puedeAnterior = offset > 0;
  const puedeSiguiente = offset + items.length < meta.total;

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Clientas</h1>
            <p className="mt-1 text-sm text-slate-600">
              Consultá el saldo de cada clienta y los días desde su último pago.
            </p>
          </div>
          <div className="flex items-center gap-4 self-start">
            {meta.saldoTotal !== undefined ? (
              <div className="text-right">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Saldo total</p>
                <p className="text-lg font-semibold text-slate-900">{formatearMoneda(meta.saldoTotal)}</p>
              </div>
            ) : null}
            {isAdmin ? (
              <button
                type="button"
                onClick={() => setDialogOpen(true)}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Nueva clienta
              </button>
            ) : null}
          </div>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-4">
            <form className="flex flex-col gap-3 lg:flex-row lg:items-end" onSubmit={handleBuscar}>
              <div className="min-w-0 flex-1">
                <label htmlFor="buscar-clienta" className="block text-sm font-medium text-slate-700">
                  Buscar
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="buscar-clienta"
                    name="q"
                    type="search"
                    value={qDraft}
                    onChange={(e) => setQDraft(e.target.value)}
                    className="block w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    placeholder="Nombre o alias"
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                    <span>Buscar</span>
                  </button>
                </div>
              </div>

              <div className="w-full lg:w-48">
                <label htmlFor="estado-clienta" className="block text-sm font-medium text-slate-700">
                  Estado
                </label>
                <select
                  id="estado-clienta"
                  name="estado"
                  value={estadoFiltro}
                  onChange={(e) => handleEstadoChange(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="activas">Activas</option>
                  <option value="inactivas">Inactivas</option>
                  <option value="todas">Todas</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pb-2 lg:pb-0">
                <input
                  id="solo-con-saldo"
                  name="conSaldo"
                  type="checkbox"
                  checked={soloConSaldo}
                  onChange={(e) => handleSoloConSaldoChange(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400"
                />
                <label htmlFor="solo-con-saldo" className="text-sm text-slate-700">
                  Solo con saldo
                </label>
              </div>
            </form>
          </div>

          {loading ? (
            <div className="p-6">
              <p className="text-sm text-slate-600" role="status" aria-live="polite">
                Cargando clientas...
              </p>
            </div>
          ) : error ? (
            <div className="p-6">
              <p className="text-sm text-red-700" role="alert" aria-live="polite">
                {error}
              </p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-3 inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                Reintentar
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="p-6">
              <p className="text-sm text-slate-700">
                {hayFiltrosActivos
                  ? "No hay resultados para esa búsqueda."
                  : "Todavía no hay clientas cargadas."}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">
                        Clienta
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">
                        Saldo
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">
                        Último pago
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">
                        Días sin pagar
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">
                        Estado
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">
                        <span className="sr-only">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {items.map((clienta) => {
                      const saldoAFavor = esSaldoAFavor(clienta.saldo);
                      const debe = Number(clienta.saldo) > 0;
                      const sinPago = debe && !clienta.ultimoPagoAt && Boolean(clienta.ultimaCompraAt);
                      // Con saldo <= 0 no se muestran días: no hay deuda que cobrar.
                      const diasTexto = !debe
                        ? "—"
                        : clienta.ultimoPagoAt
                          ? etiquetaDias(clienta.diasSinPago)
                          : clienta.ultimaCompraAt
                            ? etiquetaDias(clienta.diasDesdeUltimaCompra)
                            : "—";
                      return (
                        <tr key={clienta.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 text-slate-900">
                            <div className="font-medium">{clienta.nombre}</div>
                            {clienta.alias ? (
                              <div className="text-xs text-slate-500">{clienta.alias}</div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <div className={saldoAFavor ? "font-medium text-emerald-700" : "text-slate-900"}>
                              {formatearMoneda(clienta.saldo)}
                            </div>
                            {saldoAFavor ? (
                              <div className="text-xs font-medium text-emerald-700">Saldo a favor</div>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {clienta.ultimoPagoAt ? (
                              formatearFecha(clienta.ultimoPagoAt)
                            ) : clienta.ultimaCompraAt ? (
                              <>
                                <div>Sin pagos</div>
                                <div className="text-xs text-slate-500">
                                  Última compra: {formatearFecha(clienta.ultimaCompraAt)}
                                </div>
                              </>
                            ) : (
                              "Sin movimientos"
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {clienta.pagoVencido ? (
                              <span
                                className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 ring-1 ring-inset ring-red-200"
                                title="Más de 30 días sin pagar"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                                {diasTexto === "—" ? "Sin pagos registrados" : diasTexto}
                                {sinPago ? <span className="text-red-600">desde compra</span> : null}
                                <span className="sr-only">{sinPago ? " Más de 30 días sin pagar, no hay pagos registrados" : " Más de 30 días sin pagar"}</span>
                              </span>
                            ) : (
                              <span className="text-slate-700">
                                {diasTexto}
                                {sinPago ? <span className="ml-1 text-xs text-slate-500">desde compra</span> : null}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={[
                                "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
                                clienta.activo
                                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                                  : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200",
                              ].join(" ")}
                            >
                              {clienta.activo ? "Activa" : "Inactiva"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              href={`/clientas/detalle?id=${clienta.id}`}
                              className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                            >
                              Ver
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-600">{rangoTexto(meta, items.length)}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePaginaAnterior}
                    disabled={!puedeAnterior}
                    className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={handlePaginaSiguiente}
                    disabled={!puedeSiguiente}
                    className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {isAdmin ? (
        <NuevaClientaDialog open={dialogOpen} onOpenChange={setDialogOpen} onCreated={handleCreated} />
      ) : null}
    </main>
  );
}
