"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../../services/api";
import {
  crearMovimiento,
  esIdValido,
  obtenerClienta,
  type ClientaDetalle,
  type CrearMovimientoInput,
  type DireccionAjuste,
  type MedioPago,
  type TipoMovimiento,
} from "../../../services/clientas";
import { esSaldoAFavor, formatearMoneda } from "../../../services/format";

function parseClienteId(value: string | null): string | null {
  return esIdValido(value) ? value.trim() : null;
}

function fechaHoyLocal(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type FieldErrors = {
  tipo?: string;
  fecha?: string;
  concepto?: string;
  importe?: string;
  medioPago?: string;
  direccion?: string;
  nota?: string;
  general?: string;
};

const TIPOS: { value: TipoMovimiento; label: string }[] = [
  { value: "COMPRA", label: "Compra" },
  { value: "PAGO", label: "Pago" },
  { value: "AJUSTE", label: "Ajuste" },
];

const MEDIOS_PAGO: { value: MedioPago; label: string }[] = [
  { value: "EFECTIVO", label: "Efectivo" },
  { value: "TRANSFERENCIA", label: "Transferencia" },
  { value: "MERCADO_PAGO", label: "Mercado Pago" },
  { value: "TARJETA", label: "Tarjeta" },
  { value: "OTRO", label: "Otro" },
];

function NuevoMovimientoContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const clienteId = parseClienteId(searchParams.get("clienteId"));

  const [clienta, setClienta] = useState<ClientaDetalle | null>(null);
  const [clientaLoading, setClientaLoading] = useState(clienteId !== null);
  const [clientaError, setClientaError] = useState<string | null>(null);

  const [tipo, setTipo] = useState<TipoMovimiento>("COMPRA");
  const [fecha, setFecha] = useState<string>(() => fechaHoyLocal());
  const [concepto, setConcepto] = useState("");
  const [importe, setImporte] = useState("");
  const [medioPago, setMedioPago] = useState<MedioPago | "">("");
  const [direccion, setDireccion] = useState<DireccionAjuste | "">("");
  const [nota, setNota] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (clienteId === null) return;

    let active = true;
    void (async () => {
      try {
        const data = await obtenerClienta(clienteId);
        if (!active) return;
        setClienta(data);
        setClientaError(null);
      } catch (err) {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "No se pudo cargar la clienta.";
        setClientaError(message);
      } finally {
        if (active) setClientaLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [clienteId]);

  function validar(): { ok: true; input: CrearMovimientoInput } | { ok: false; errors: FieldErrors } {
    const errors: FieldErrors = {};
    const conceptoLimpio = concepto.trim();
    const notaLimpia = nota.trim();

    if (!tipo) {
      errors.tipo = "Seleccioná un tipo de movimiento.";
    }
    if (!fecha) {
      errors.fecha = "La fecha es obligatoria.";
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      errors.fecha = "La fecha no tiene un formato válido.";
    }

    if (!conceptoLimpio) {
      errors.concepto = "El concepto es obligatorio.";
    }

    const importeTexto = importe.trim();
    const importeNumero = Number(importeTexto);
    if (!importeTexto) {
      errors.importe = "El importe es obligatorio.";
    } else if (!Number.isFinite(importeNumero) || importeNumero <= 0) {
      errors.importe = "El importe debe ser un número mayor a 0.";
    } else if (!/^\d+(\.\d{1,2})?$/.test(importeTexto)) {
      errors.importe = "El importe admite como máximo 2 decimales.";
    }

    if (tipo === "PAGO") {
      if (!medioPago) {
        errors.medioPago = "Seleccioná un medio de pago.";
      }
    }

    if (tipo === "AJUSTE") {
      if (direccion !== "SUMA" && direccion !== "RESTA") {
        errors.direccion = "Seleccioná si el ajuste suma o resta deuda.";
      }
      if (!notaLimpia) {
        errors.nota = "La nota es obligatoria para un ajuste.";
      }
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    const input: CrearMovimientoInput = {
      fecha,
      tipo,
      concepto: conceptoLimpio,
      importe: importeNumero,
    };

    if (tipo === "PAGO" && medioPago) {
      input.medioPago = medioPago;
    }
    if (tipo === "AJUSTE" && (direccion === "SUMA" || direccion === "RESTA")) {
      input.direccion = direccion;
    }
    if (notaLimpia) {
      input.nota = notaLimpia;
    }

    return { ok: true, input };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (clienteId === null) return;

    const result = validar();
    if (!result.ok) {
      setFieldErrors(result.errors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const response = await crearMovimiento(clienteId, result.input);
      toast.success(`Movimiento registrado. Saldo actual: ${formatearMoneda(response.saldo)}.`);
      router.push(`/clientas/detalle?id=${clienteId}`);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo registrar el movimiento.";
      setFieldErrors({ general: message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  function handleTipoChange(nextTipo: TipoMovimiento): void {
    setTipo(nextTipo);
    setFieldErrors((prev) => ({ ...prev, tipo: undefined, medioPago: undefined, direccion: undefined, nota: undefined, general: undefined }));
    if (nextTipo !== "PAGO") {
      setMedioPago("");
    }
    if (nextTipo !== "AJUSTE") {
      setDireccion("");
    }
  }

  if (clienteId === null) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-3xl">
          <Link
            href="/clientas"
            className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a clientas
          </Link>
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
            <p className="text-sm text-slate-700">No se seleccionó ninguna clienta para registrar el movimiento.</p>
            <Link
              href="/clientas"
              className="mt-4 inline-flex items-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Ir a clientas
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const saldoAFavor = clienta ? esSaldoAFavor(clienta.saldo) : false;

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6">
          <Link
            href={`/clientas/detalle?id=${clienteId}`}
            className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver al detalle
          </Link>
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">Nuevo movimiento</h1>
          {clientaLoading ? (
            <p className="mt-1 text-sm text-slate-600" role="status" aria-live="polite">
              Cargando clienta...
            </p>
          ) : clientaError ? (
            <p className="mt-1 text-sm text-red-700" role="alert" aria-live="polite">
              {clientaError}
            </p>
          ) : clienta ? (
            <p className="mt-1 text-sm text-slate-600">
              Clienta: <span className="font-medium text-slate-900">{clienta.nombre}</span>
              {" · "}
              Saldo actual:{" "}
              <span className={saldoAFavor ? "font-medium text-emerald-700" : "font-medium text-slate-900"}>
                {saldoAFavor ? `Saldo a favor ${formatearMoneda(clienta.saldo)}` : formatearMoneda(clienta.saldo)}
              </span>
            </p>
          ) : null}
        </header>

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="mb-5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <p><span className="font-medium">Pago:</span> resta deuda. <span className="font-medium">Compra:</span> suma deuda.</p>
            <p className="mt-1"><span className="font-medium">Ajuste:</span> corrige el saldo según la dirección elegida.</p>
            <p className="mt-1">Si se trata de una renegociación de deuda, registrala como una <span className="font-medium">compra</span> con un concepto y una nota claros (no hay un tipo separado).</p>
          </div>

          <form className="space-y-5" onSubmit={(e) => void handleSubmit(e)} noValidate>
            {fieldErrors.general ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" aria-live="polite">
                {fieldErrors.general}
              </p>
            ) : null}

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="mov-tipo" className="block text-sm font-medium text-slate-700">
                  Tipo <span className="text-red-600">*</span>
                </label>
                <select
                  id="mov-tipo"
                  name="tipo"
                  value={tipo}
                  onChange={(e) => handleTipoChange(e.target.value as TipoMovimiento)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  aria-invalid={fieldErrors.tipo ? "true" : "false"}
                  aria-describedby={fieldErrors.tipo ? "mov-tipo-error" : undefined}
                >
                  {TIPOS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.tipo ? (
                  <p id="mov-tipo-error" className="mt-1 text-sm text-red-600" aria-live="polite">{fieldErrors.tipo}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="mov-fecha" className="block text-sm font-medium text-slate-700">
                  Fecha <span className="text-red-600">*</span>
                </label>
                <input
                  id="mov-fecha"
                  name="fecha"
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  aria-invalid={fieldErrors.fecha ? "true" : "false"}
                  aria-describedby={fieldErrors.fecha ? "mov-fecha-error" : undefined}
                />
                {fieldErrors.fecha ? (
                  <p id="mov-fecha-error" className="mt-1 text-sm text-red-600" aria-live="polite">{fieldErrors.fecha}</p>
                ) : null}
              </div>
            </div>

            <div>
              <label htmlFor="mov-concepto" className="block text-sm font-medium text-slate-700">
                Concepto <span className="text-red-600">*</span>
              </label>
              <input
                id="mov-concepto"
                name="concepto"
                type="text"
                value={concepto}
                onChange={(e) => setConcepto(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Ej: Compra de productos / Pago en efectivo"
                aria-invalid={fieldErrors.concepto ? "true" : "false"}
                aria-describedby={fieldErrors.concepto ? "mov-concepto-error" : undefined}
              />
              {fieldErrors.concepto ? (
                <p id="mov-concepto-error" className="mt-1 text-sm text-red-600" aria-live="polite">{fieldErrors.concepto}</p>
              ) : null}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="mov-importe" className="block text-sm font-medium text-slate-700">
                  Importe <span className="text-red-600">*</span>
                </label>
                <input
                  id="mov-importe"
                  name="importe"
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  value={importe}
                  onChange={(e) => setImporte(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  placeholder="0,00"
                  aria-invalid={fieldErrors.importe ? "true" : "false"}
                  aria-describedby={fieldErrors.importe ? "mov-importe-error" : undefined}
                />
                {fieldErrors.importe ? (
                  <p id="mov-importe-error" className="mt-1 text-sm text-red-600" aria-live="polite">{fieldErrors.importe}</p>
                ) : null}
              </div>

              {tipo === "PAGO" ? (
                <div>
                  <label htmlFor="mov-medio-pago" className="block text-sm font-medium text-slate-700">
                    Medio de pago <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="mov-medio-pago"
                    name="medioPago"
                    value={medioPago}
                    onChange={(e) => setMedioPago(e.target.value as MedioPago | "")}
                    className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    aria-invalid={fieldErrors.medioPago ? "true" : "false"}
                    aria-describedby={fieldErrors.medioPago ? "mov-medio-pago-error" : undefined}
                  >
                    <option value="">Seleccionar...</option>
                    {MEDIOS_PAGO.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.medioPago ? (
                    <p id="mov-medio-pago-error" className="mt-1 text-sm text-red-600" aria-live="polite">{fieldErrors.medioPago}</p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {tipo === "AJUSTE" ? (
              <fieldset>
                <legend className="block text-sm font-medium text-slate-700">
                  Dirección del ajuste <span className="text-red-600">*</span>
                </legend>
                <p className="mt-1 text-sm text-slate-500">Indicá si el ajuste aumenta o reduce la deuda.</p>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:gap-6">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="radio"
                      name="direccion"
                      value="SUMA"
                      checked={direccion === "SUMA"}
                      onChange={() => setDireccion("SUMA")}
                      className="h-4 w-4 border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400"
                    />
                    Suma deuda
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="radio"
                      name="direccion"
                      value="RESTA"
                      checked={direccion === "RESTA"}
                      onChange={() => setDireccion("RESTA")}
                      className="h-4 w-4 border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400"
                    />
                    Resta deuda
                  </label>
                </div>
                {fieldErrors.direccion ? (
                  <p className="mt-2 text-sm text-red-600" role="alert" aria-live="polite">{fieldErrors.direccion}</p>
                ) : null}
              </fieldset>
            ) : null}

            <div>
              <label htmlFor="mov-nota" className="block text-sm font-medium text-slate-700">
                Nota {tipo === "AJUSTE" ? <span className="text-red-600">*</span> : <span className="font-normal text-slate-500">(opcional)</span>}
              </label>
              <textarea
                id="mov-nota"
                name="nota"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                rows={3}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder={tipo === "AJUSTE" ? "Explicá el motivo del ajuste" : "Aclaración opcional"}
                aria-invalid={fieldErrors.nota ? "true" : "false"}
                aria-describedby={fieldErrors.nota ? "mov-nota-error" : undefined}
              />
              {fieldErrors.nota ? (
                <p id="mov-nota-error" className="mt-1 text-sm text-red-600" aria-live="polite">{fieldErrors.nota}</p>
              ) : null}
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
              <Link
                href={`/clientas/detalle?id=${clienteId}`}
                className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                Cancelar
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Guardando..." : "Registrar movimiento"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}

export default function NuevoMovimientoPage() {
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
      <NuevoMovimientoContent />
    </Suspense>
  );
}
