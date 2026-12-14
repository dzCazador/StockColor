"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Dialog } from "radix-ui";
import { AlertTriangle, ArrowLeft, Plus, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../../services/api";
import {
  anularMovimiento,
  esIdValido,
  listarMovimientos,
  obtenerClienta,
  type ClientaDetalle,
  type Movimiento,
  type Paginacion,
} from "../../../services/clientas";
import { esSaldoAFavor, etiquetaDias, formatearFecha, formatearMoneda } from "../../../services/format";
import { useAuth } from "../../../providers/auth-provider";

const LIMITE_MOVIMIENTOS = 20;

function parseId(value: string | null): string | null {
  return esIdValido(value) ? value.trim() : null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function rangoTexto(meta: Paginacion, cantidad: number): string {
  if (meta.total === 0 || cantidad === 0) return "Mostrando 0 de 0";
  const desde = meta.offset + 1;
  const hasta = meta.offset + cantidad;
  return `Mostrando ${desde}–${hasta} de ${meta.total}`;
}

function estadoMovimiento(mov: Movimiento): string {
  if (mov.anulado) return "Anulado";
  if (mov.esContraasiento) return "Contraasiento";
  return "—";
}

function claseImporte(mov: Movimiento): string {
  if (mov.esContraasiento) return "text-slate-600";
  const monto = Number(mov.importe);
  if (monto < 0) return "font-medium text-emerald-700";
  if (monto > 0) return "font-medium text-red-700";
  return "text-slate-700";
}

type AnularDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  movimiento: Movimiento | null;
  onConfirm: (nota: string) => Promise<void>;
  confirming: boolean;
  error: string | null;
};

function AnularMovimientoDialog({
  open,
  onOpenChange,
  movimiento,
  onConfirm,
  confirming,
  error,
}: AnularDialogProps) {
  const [nota, setNota] = useState("");
  const [notaError, setNotaError] = useState<string | null>(null);

  function handleOpenChange(next: boolean): void {
    if (!next) {
      setNota("");
      setNotaError(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const notaLimpia = nota.trim();
    if (!notaLimpia) {
      setNotaError("La nota es obligatoria para anular un movimiento.");
      return;
    }
    setNotaError(null);
    await onConfirm(notaLimpia);
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-900/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border border-slate-200 bg-white p-6 shadow-lg focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-semibold text-slate-900">Anular movimiento</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-600">
                Se va a generar un contraasiento para dejar sin efecto este movimiento. Esta acción no se puede deshacer.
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

          {movimiento ? (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <p className="font-medium">Movimiento a anular</p>
              <p className="mt-1">
                {formatearFecha(movimiento.fecha)} · {movimiento.tipo} · {movimiento.concepto} · {formatearMoneda(movimiento.importe)}
              </p>
            </div>
          ) : null}

          <form className="mt-4 space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            {error ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" aria-live="polite">
                {error}
              </p>
            ) : null}

            <div>
              <label htmlFor="anular-nota" className="block text-sm font-medium text-slate-700">
                Nota <span className="text-red-600">*</span>
              </label>
              <textarea
                id="anular-nota"
                name="nota"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                rows={3}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Indicá el motivo de la anulación"
                aria-invalid={notaError ? "true" : "false"}
                aria-describedby={notaError ? "anular-nota-error" : undefined}
              />
              {notaError ? (
                <p id="anular-nota-error" className="mt-1 text-sm text-red-600" aria-live="polite">
                  {notaError}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-3">
              <Dialog.Close asChild>
                <button
                  type="button"
                  disabled={confirming}
                  className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancelar
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={confirming}
                className="inline-flex items-center justify-center rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {confirming ? "Anulando..." : "Confirmar anulación"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ClientaDetalleContent() {
  const searchParams = useSearchParams();
  const clientaId = parseId(searchParams.get("id"));
  const { rol } = useAuth();
  const isAdmin = rol === "ADMIN";

  const [clienta, setClienta] = useState<ClientaDetalle | null>(null);
  const [clientaLoading, setClientaLoading] = useState(clientaId !== null);
  const [clientaError, setClientaError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [movMeta, setMovMeta] = useState<Paginacion>({ total: 0, limit: LIMITE_MOVIMIENTOS, offset: 0 });
  const [movLoading, setMovLoading] = useState(clientaId !== null);
  const [movError, setMovError] = useState<string | null>(null);
  const [movOffset, setMovOffset] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);

  const [anularOpen, setAnularOpen] = useState(false);
  const [movimientoAAnular, setMovimientoAAnular] = useState<Movimiento | null>(null);
  const [anulando, setAnulando] = useState(false);
  const [anularError, setAnularError] = useState<string | null>(null);

  const cargarClienta = useCallback(async (id: string): Promise<ClientaDetalle> => {
    return obtenerClienta(id);
  }, []);

  const cargarMovimientos = useCallback(
    async (id: string, offset: number): Promise<{ data: Movimiento[]; meta: Paginacion }> => {
      return listarMovimientos(id, { limit: LIMITE_MOVIMIENTOS, offset });
    },
    [],
  );

  useEffect(() => {
    if (clientaId === null) return;

    let active = true;
    void (async () => {
      try {
        const data = await cargarClienta(clientaId);
        if (!active) return;
        setClienta(data);
        setClientaError(null);
        setNotFound(false);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setClienta(null);
          setClientaError(null);
        } else {
          const message = err instanceof ApiError ? err.message : "No se pudo cargar la clienta.";
          setClientaError(message);
          toast.error(message);
        }
      } finally {
        if (active) setClientaLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [clientaId, reloadTick, cargarClienta]);

  useEffect(() => {
    if (clientaId === null) return;

    let active = true;
    void (async () => {
      try {
        const result = await cargarMovimientos(clientaId, movOffset);
        if (!active) return;
        setMovimientos(result.data);
        setMovMeta(result.meta);
        setMovError(null);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setMovimientos([]);
          setMovMeta({ total: 0, limit: LIMITE_MOVIMIENTOS, offset: movOffset });
          setMovError(null);
        } else {
          const message = err instanceof ApiError ? err.message : "No se pudieron cargar los movimientos.";
          setMovError(message);
          toast.error(message);
        }
      } finally {
        if (active) setMovLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [clientaId, movOffset, reloadTick, cargarMovimientos]);

  function handleRetry(): void {
    setClientaLoading(true);
    setMovLoading(true);
    setClientaError(null);
    setMovError(null);
    setNotFound(false);
    setReloadTick((n) => n + 1);
  }

  function handleRetryMovimientos(): void {
    setMovLoading(true);
    setMovError(null);
    setReloadTick((n) => n + 1);
  }

  function handleMovPaginaSiguiente(): void {
    setMovLoading(true);
    setMovError(null);
    setMovOffset((prev) => prev + LIMITE_MOVIMIENTOS);
  }

  function handleMovPaginaAnterior(): void {
    setMovLoading(true);
    setMovError(null);
    setMovOffset((prev) => Math.max(0, prev - LIMITE_MOVIMIENTOS));
  }

  function abrirAnulacion(mov: Movimiento): void {
    setMovimientoAAnular(mov);
    setAnularError(null);
    setAnularOpen(true);
  }

  async function confirmarAnulacion(nota: string): Promise<void> {
    if (!movimientoAAnular) return;
    setAnulando(true);
    setAnularError(null);
    try {
      const result = await anularMovimiento(movimientoAAnular.id, nota);
      toast.success(`Movimiento anulado. Saldo actual: ${formatearMoneda(result.saldo)}.`);
      setAnularOpen(false);
      setMovimientoAAnular(null);
      setClientaLoading(true);
      setMovLoading(true);
      setReloadTick((n) => n + 1);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo anular el movimiento.";
      setAnularError(message);
      toast.error(message);
      if (err instanceof ApiError && err.code === "MOVEMENT_ALREADY_VOIDED") {
        setClientaLoading(true);
        setMovLoading(true);
        setReloadTick((n) => n + 1);
      }
    } finally {
      setAnulando(false);
    }
  }

  if (clientaId === null) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/clientas"
            className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a clientas
          </Link>
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
            <p className="text-sm text-slate-700">No se seleccionó ninguna clienta.</p>
          </div>
        </div>
      </main>
    );
  }

  if (clientaLoading && !clienta && !clientaError && !notFound) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm text-slate-600" role="status" aria-live="polite">
            Cargando clienta...
          </p>
        </div>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/clientas"
            className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a clientas
          </Link>
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-6">
            <h1 className="text-lg font-semibold text-red-800">Clienta no encontrada</h1>
            <p className="mt-2 text-sm text-red-700">La clienta que buscás no existe o no está disponible.</p>
          </div>
        </div>
      </main>
    );
  }

  if (clientaError && !clienta) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/clientas"
            className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a clientas
          </Link>
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
            <p className="text-sm text-red-700" role="alert" aria-live="polite">
              {clientaError}
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-3 inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Reintentar
            </button>
          </div>
        </div>
      </main>
    );
  }

  async function handleImprimirCuenta(): Promise<void> {
    if (!clienta) return;
    let todos: Movimiento[] = [];
    try {
      let offsetMov = 0;
      const limite = 100;
      for (;;) {
        const res = await listarMovimientos(clienta.id, { limit: limite, offset: offsetMov });
        todos = todos.concat(res.data);
        if (todos.length >= res.meta.total || res.data.length === 0) break;
        offsetMov += res.data.length;
      }
    } catch {
      toast.error("No se pudo cargar la cuenta corriente para imprimir.");
      return;
    }
    const filas = todos
      .map((mov) => {
        const importe = formatearMoneda(mov.importe);
        const saldo = mov.saldo !== undefined ? formatearMoneda(mov.saldo) : "—";
        return `<tr>
          <td>${formatearFecha(mov.fecha)}</td>
          <td>${mov.tipo}</td>
          <td>${escapeHtml(mov.concepto)}</td>
          <td style="text-align:right">${importe}</td>
          <td style="text-align:right">${saldo}</td>
        </tr>`;
      })
      .join("");

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Cuenta corriente - ${escapeHtml(clienta.nombre)}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; color: #111; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th, td { border-bottom: 1px solid #ddd; padding: 6px 4px; text-align: left; }
    th { background: #f5f5f5; }
    .total { margin-top: 16px; font-size: 16px; font-weight: bold; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <h1>Cuenta corriente</h1>
  <p><strong>Clienta:</strong> ${escapeHtml(clienta.nombre)}${clienta.alias ? ` (${escapeHtml(clienta.alias)})` : ""}</p>
  <p><strong>Fecha:</strong> ${new Date().toLocaleDateString("es-AR")}</p>
  <p class="total">Saldo: ${formatearMoneda(clienta.saldo)}</p>
  <table>
    <thead><tr><th>Fecha</th><th>Tipo</th><th>Concepto</th><th style="text-align:right">Importe</th><th style="text-align:right">Saldo</th></tr></thead>
    <tbody>${filas || '<tr><td colspan="5">Sin movimientos</td></tr>'}</tbody>
  </table>
  <script>window.onload = () => window.print();</script>
</body>
</html>`;

    const ventana = window.open("", "_blank");
    if (!ventana) {
      toast.error("No se pudo abrir la ventana de impresión.");
      return;
    }
    ventana.document.open();
    ventana.document.write(html);
    ventana.document.close();
  }

  const saldoAFavor = clienta ? esSaldoAFavor(clienta.saldo) : false;
  const debe = clienta ? Number(clienta.saldo) > 0 : false;
  const sinPago = clienta ? debe && !clienta.ultimoPagoAt && Boolean(clienta.ultimaCompraAt) : false;
  // Con saldo <= 0 no se muestran días: no hay deuda que cobrar.
  const diasTexto = clienta && debe
    ? clienta.ultimoPagoAt
      ? etiquetaDias(clienta.diasSinPago)
      : clienta.ultimaCompraAt
        ? etiquetaDias(clienta.diasDesdeUltimaCompra)
        : "—"
    : "—";
  const puedeAnterior = movOffset > 0;
  const puedeSiguiente = movOffset + movimientos.length < movMeta.total;

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <Link
            href="/clientas"
            className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a clientas
          </Link>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-semibold text-slate-900">
                  {clienta?.nombre ?? "Detalle de clienta"}
                </h1>
                {clienta ? (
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
                ) : null}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                {clienta?.alias ? <span>Alias: {clienta.alias}</span> : null}
                {clienta?.telefono ? <span>Teléfono: {clienta.telefono}</span> : null}
                {!clienta?.alias && !clienta?.telefono ? <span>Sin alias ni teléfono cargados.</span> : null}
              </div>
            </div>

            <div className="flex items-center gap-2 self-start">
              {clienta ? (
                <button
                  type="button"
                  onClick={() => void handleImprimirCuenta()}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  Imprimir
                </button>
              ) : null}
              {isAdmin && clienta ? (
                <Link
                  href={`/comprobantes/nuevo?clienteId=${clienta.id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Nuevo remito
                </Link>
              ) : null}
              {isAdmin && clienta ? (
                <Link
                  href={`/movimientos/nuevo?clienteId=${clienta.id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
                >
                  Pago / ajuste
                </Link>
              ) : null}
            </div>
          </div>
        </header>

        {clientaError && clienta ? (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" aria-live="polite">
            {clientaError}
          </div>
        ) : null}

        <section className="mb-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-sm font-medium text-slate-600">Saldo</p>
            <p className={["mt-2 text-2xl font-semibold", saldoAFavor ? "text-emerald-700" : "text-slate-900"].join(" ")}>
              {clienta ? (saldoAFavor ? `Saldo a favor: ${formatearMoneda(clienta.saldo)}` : formatearMoneda(clienta.saldo)) : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-sm font-medium text-slate-600">Último pago</p>
            {clienta ? (
              clienta.ultimoPagoAt ? (
                <p className="mt-2 text-2xl font-semibold text-slate-900">
                  {formatearFecha(clienta.ultimoPagoAt)}
                </p>
              ) : clienta.ultimaCompraAt ? (
                <>
                  <p className="mt-2 text-2xl font-semibold text-slate-900">Sin pagos</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Última compra: {formatearFecha(clienta.ultimaCompraAt)}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-2xl font-semibold text-slate-900">Sin movimientos</p>
              )
            ) : (
              <p className="mt-2 text-2xl font-semibold text-slate-900">—</p>
            )}
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-sm font-medium text-slate-600">Días sin pagar</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">
              {clienta ? (
                clienta.pagoVencido ? (
                  <span
                    className="inline-flex flex-wrap items-center gap-1.5 rounded-lg bg-red-50 px-2 py-1 text-xl font-semibold text-red-700 ring-1 ring-inset ring-red-200"
                    title="Más de 30 días sin pagar"
                  >
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                    {diasTexto === "—" ? "Sin pagos registrados" : diasTexto}
                    {sinPago ? <span className="text-base font-medium text-red-600">desde compra</span> : null}
                    <span className="sr-only">{sinPago ? " Más de 30 días sin pagar, no hay pagos registrados" : " Más de 30 días sin pagar"}</span>
                  </span>
                ) : (
                  <>
                    {diasTexto}
                    {sinPago ? <span className="ml-1 text-sm font-medium text-slate-500">desde compra</span> : null}
                  </>
                )
              ) : (
                "—"
              )}
            </p>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-4">
            <h2 className="text-lg font-semibold text-slate-900">Movimientos</h2>
            <p className="mt-1 text-sm text-slate-600">Historial de la cuenta corriente.</p>
          </div>

          {movLoading ? (
            <div className="p-6">
              <p className="text-sm text-slate-600" role="status" aria-live="polite">
                Cargando movimientos...
              </p>
            </div>
          ) : movError ? (
            <div className="p-6">
              <p className="text-sm text-red-700" role="alert" aria-live="polite">
                {movError}
              </p>
              <button
                type="button"
                onClick={handleRetryMovimientos}
                className="mt-3 inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                Reintentar
              </button>
            </div>
          ) : movimientos.length === 0 ? (
            <div className="p-6">
              <p className="text-sm text-slate-700">Esta clienta todavía no tiene movimientos.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Fecha</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Tipo</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Concepto</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Importe</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Saldo</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Medio de pago</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Estado</th>
                      {isAdmin ? (
                        <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Acciones</th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {movimientos.map((mov) => {
                      const puedeAnular = isAdmin && !mov.anulado && !mov.esContraasiento;
                      return (
                        <tr key={mov.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatearFecha(mov.fecha)}</td>
                          <td className="px-4 py-3 text-slate-700">{mov.tipo}</td>
                          <td className="px-4 py-3 text-slate-900">
                            <div>{mov.concepto}</div>
                            {mov.nota ? <div className="mt-1 text-xs text-slate-500">Nota: {mov.nota}</div> : null}
                          </td>
                          <td className={`whitespace-nowrap px-4 py-3 ${claseImporte(mov)}`}>
                            {formatearMoneda(mov.importe)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                            {mov.saldo !== undefined ? formatearMoneda(mov.saldo) : "—"}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{mov.medioPago ?? "—"}</td>
                          <td className="px-4 py-3 text-slate-700">{estadoMovimiento(mov)}</td>
                          {isAdmin ? (
                            <td className="px-4 py-3">
                              {puedeAnular ? (
                                <button
                                  type="button"
                                  onClick={() => abrirAnulacion(mov)}
                                  className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-red-700 underline decoration-red-200 underline-offset-4 hover:text-red-800 hover:decoration-red-400 focus:outline-none focus:ring-2 focus:ring-red-400"
                                >
                                  Anular
                                </button>
                              ) : (
                                <span className="text-sm text-slate-400">—</span>
                              )}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-600">{rangoTexto(movMeta, movimientos.length)}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleMovPaginaAnterior}
                    disabled={!puedeAnterior}
                    className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={handleMovPaginaSiguiente}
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
        <AnularMovimientoDialog
          key={movimientoAAnular?.id ?? "anular"}
          open={anularOpen}
          onOpenChange={(next) => {
            if (!next) {
              setAnularError(null);
              setMovimientoAAnular(null);
            }
            setAnularOpen(next);
          }}
          movimiento={movimientoAAnular}
          onConfirm={confirmarAnulacion}
          confirming={anulando}
          error={anularError}
        />
      ) : null}
    </main>
  );
}

export default function ClientaDetallePage() {
  return (
    <Suspense
      fallback={
        <main className="p-6">
          <p className="text-sm text-slate-600" role="status" aria-live="polite">
            Cargando...
          </p>
        </main>
      }
    >
      <ClientaDetalleContent />
    </Suspense>
  );
}
