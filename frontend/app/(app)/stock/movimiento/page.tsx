"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../../services/api";
import { esIdValido } from "../../../services/clientas";
import { formatearCantidad } from "../../../services/format";
import {
  crearMovimientoStock,
  etiquetaVariante,
  MOTIVOS_MOVIMIENTO_STOCK,
  obtenerVariante,
  TIPOS_MOVIMIENTO_STOCK,
  type DireccionAjusteStock,
  type MotivoMovimientoStock,
  type TipoMovimientoStock,
  type VarianteConProducto,
} from "../../../services/stock";

function parseId(value: string | null): string | null {
  return esIdValido(value) ? value.trim() : null;
}

type FieldErrors = {
  tipo?: string;
  cantidad?: string;
  direccion?: string;
  motivo?: string;
  general?: string;
};

function calcularStockResultante(
  stockActual: string,
  tipo: TipoMovimientoStock,
  cantidad: number,
  direccion: DireccionAjusteStock | "",
): number | null {
  const actual = Number(stockActual);
  if (!Number.isFinite(actual) || !Number.isFinite(cantidad)) return null;
  if (tipo === "ENTRADA") return actual + cantidad;
  if (tipo === "SALIDA") return actual - cantidad;
  if (tipo === "AJUSTE") {
    if (direccion === "SUMA") return actual + cantidad;
    if (direccion === "RESTA") return actual - cantidad;
    return null;
  }
  return null;
}

function StockMovimientoContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const varianteId = parseId(searchParams.get("varianteId"));

  const [variante, setVariante] = useState<VarianteConProducto | null>(null);
  const [loading, setLoading] = useState(varianteId !== null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [tipo, setTipo] = useState<TipoMovimientoStock>("ENTRADA");
  const [cantidad, setCantidad] = useState("");
  const [direccion, setDireccion] = useState<DireccionAjusteStock | "">("");
  const [motivo, setMotivo] = useState<MotivoMovimientoStock>("COMPRA_PROVEEDOR");
  const [nota, setNota] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (varianteId === null) return;
    let active = true;
    void (async () => {
      try {
        const data = await obtenerVariante(varianteId);
        if (!active) return;
        setVariante(data);
        setLoadError(null);
        setNotFound(false);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setVariante(null);
          setLoadError(null);
        } else {
          const message = err instanceof ApiError ? err.message : "No se pudo cargar la variante.";
          setLoadError(message);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [varianteId]);

  const cantidadNumero = useMemo(() => {
    const texto = cantidad.trim();
    if (!texto) return null;
    if (!/^\d+(\.\d{1,2})?$/.test(texto)) return null;
    const numero = Number(texto);
    if (!Number.isFinite(numero) || numero <= 0) return null;
    return numero;
  }, [cantidad]);

  const stockResultante = useMemo(() => {
    if (!variante || cantidadNumero === null) return null;
    return calcularStockResultante(variante.stockActual, tipo, cantidadNumero, direccion);
  }, [variante, tipo, cantidadNumero, direccion]);

  const requiereDireccion = tipo === "AJUSTE";
  const resultadoNegativo = stockResultante !== null && stockResultante < 0;
  const faltaDireccion = requiereDireccion && direccion === "";

  function handleTipoChange(nextTipo: TipoMovimientoStock): void {
    setTipo(nextTipo);
    setFieldErrors((prev) => ({ ...prev, tipo: undefined, direccion: undefined, general: undefined }));
    if (nextTipo !== "AJUSTE") {
      setDireccion("");
    }
  }

  function validar(): FieldErrors {
    const errors: FieldErrors = {};
    if (!tipo) errors.tipo = "Seleccioná un tipo de movimiento.";
    const texto = cantidad.trim();
    if (!texto) {
      errors.cantidad = "La cantidad es obligatoria.";
    } else if (!/^\d+(\.\d{1,2})?$/.test(texto)) {
      errors.cantidad = "Ingresá una cantidad válida con hasta 2 decimales.";
    } else {
      const numero = Number(texto);
      if (!Number.isFinite(numero) || numero <= 0) {
        errors.cantidad = "La cantidad debe ser mayor a 0.";
      }
    }
    if (tipo === "AJUSTE" && direccion === "") {
      errors.direccion = "Seleccioná si el ajuste suma o resta stock.";
    }
    if (!motivo) errors.motivo = "Seleccioná un motivo.";
    return errors;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!variante || varianteId === null) return;

    const errors = validar();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    if (resultadoNegativo) {
      setFieldErrors({ general: "El stock no puede quedar negativo." });
      return;
    }
    if (cantidadNumero === null) return;

    setFieldErrors({});
    setSaving(true);
    try {
      const result = await crearMovimientoStock({
        varianteId: variante.id,
        tipo,
        cantidad: cantidadNumero,
        motivo,
        ...(tipo === "AJUSTE" && (direccion === "SUMA" || direccion === "RESTA") ? { direccion } : {}),
        ...(nota.trim() ? { nota: nota.trim() } : {}),
      });
      toast.success(`Movimiento registrado. Stock actual: ${formatearCantidad(result.variante.stockActual)}.`);
      router.push(`/stock/detalle?id=${variante.producto.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "STOCK_INSUFICIENTE" || err.code === "INVALID_AMOUNT") {
          setFieldErrors({ general: err.message });
        } else {
          setFieldErrors({ general: err.message });
        }
        toast.error(err.message);
      } else {
        const message = "No se pudo registrar el movimiento.";
        setFieldErrors({ general: message });
        toast.error(message);
      }
    } finally {
      setSaving(false);
    }
  }

  if (varianteId === null) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-3xl">
          <Link href="/stock" className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a stock
          </Link>
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
            <p className="text-sm text-slate-700">No se seleccionó ninguna variante para registrar el movimiento.</p>
            <Link href="/stock" className="mt-4 inline-flex items-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400">
              Ir a stock
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (loading && !variante && !loadError && !notFound) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-3xl">
          <p className="text-sm text-slate-600" role="status" aria-live="polite">Cargando variante...</p>
        </div>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-3xl">
          <Link href="/stock" className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a stock
          </Link>
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-6">
            <h1 className="text-lg font-semibold text-red-800">Variante no encontrada</h1>
            <p className="mt-2 text-sm text-red-700">La variante que buscás no existe o no está disponible.</p>
          </div>
        </div>
      </main>
    );
  }

  if (loadError && !variante) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-3xl">
          <Link href="/stock" className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a stock
          </Link>
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
            <p className="text-sm text-red-700" role="alert">{loadError}</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6">
          <Link
            href={variante ? `/stock/detalle?id=${variante.producto.id}` : "/stock"}
            className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {variante ? "Volver al detalle" : "Volver a stock"}
          </Link>
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">Movimiento de stock</h1>
          {variante ? (
            <p className="mt-1 text-sm text-slate-600">
              <span className="font-medium text-slate-900">{variante.producto.nombre}</span>
              {variante.producto.marca ? ` · ${variante.producto.marca}` : ""}
              {" · "}
              {etiquetaVariante(variante)}
            </p>
          ) : null}
        </header>

        {variante ? (
          <section className="mb-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-600">Stock actual</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{formatearCantidad(variante.stockActual)}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-600">Stock deseado</p>
              <p className="mt-2 text-2xl font-semibold text-slate-900">{formatearCantidad(variante.stockDeseado)}</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <p className="text-sm font-medium text-slate-600">Faltante</p>
              <p className={`mt-2 text-2xl font-semibold ${Number(variante.faltante) > 0 ? "text-amber-700" : "text-slate-900"}`}>
                {formatearCantidad(variante.faltante)}
              </p>
            </div>
          </section>
        ) : null}

        <section className="rounded-lg border border-slate-200 bg-white p-6">
          <div className="mb-5 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            <p><span className="font-medium">Entrada:</span> suma stock. <span className="font-medium">Salida:</span> resta stock.</p>
            <p className="mt-1"><span className="font-medium">Ajuste:</span> corrige el stock según la dirección elegida.</p>
          </div>

          <form className="space-y-5" onSubmit={(e) => void handleSubmit(e)} noValidate>
            {fieldErrors.general ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" aria-live="polite">
                {fieldErrors.general}
              </p>
            ) : null}

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="sm-tipo" className="block text-sm font-medium text-slate-700">
                  Tipo <span className="text-red-600">*</span>
                </label>
                <select
                  id="sm-tipo"
                  value={tipo}
                  onChange={(e) => handleTipoChange(e.target.value as TipoMovimientoStock)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  aria-invalid={fieldErrors.tipo ? "true" : "false"}
                >
                  {TIPOS_MOVIMIENTO_STOCK.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
                {fieldErrors.tipo ? <p className="mt-1 text-sm text-red-600">{fieldErrors.tipo}</p> : null}
              </div>

              <div>
                <label htmlFor="sm-cantidad" className="block text-sm font-medium text-slate-700">
                  Cantidad <span className="text-red-600">*</span>
                </label>
                <input
                  id="sm-cantidad"
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  placeholder="0,00"
                  aria-invalid={fieldErrors.cantidad ? "true" : "false"}
                />
                {fieldErrors.cantidad ? <p className="mt-1 text-sm text-red-600">{fieldErrors.cantidad}</p> : null}
              </div>
            </div>

            {tipo === "AJUSTE" ? (
              <fieldset>
                <legend className="block text-sm font-medium text-slate-700">
                  Dirección del ajuste <span className="text-red-600">*</span>
                </legend>
                <p className="mt-1 text-sm text-slate-500">Indicá si el ajuste aumenta o reduce el stock.</p>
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
                    Suma stock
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
                    Resta stock
                  </label>
                </div>
                {fieldErrors.direccion ? <p className="mt-2 text-sm text-red-600" role="alert">{fieldErrors.direccion}</p> : null}
              </fieldset>
            ) : null}

            <div>
              <label htmlFor="sm-motivo" className="block text-sm font-medium text-slate-700">
                Motivo <span className="text-red-600">*</span>
              </label>
              <select
                id="sm-motivo"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value as MotivoMovimientoStock)}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                {MOTIVOS_MOVIMIENTO_STOCK.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
              {fieldErrors.motivo ? <p className="mt-1 text-sm text-red-600">{fieldErrors.motivo}</p> : null}
            </div>

            <div>
              <label htmlFor="sm-nota" className="block text-sm font-medium text-slate-700">
                Nota <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <textarea
                id="sm-nota"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                rows={3}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Aclaración opcional"
              />
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
              <p className="font-medium text-slate-800">Stock resultante</p>
              {stockResultante === null ? (
                <p className="mt-1 text-slate-600">
                  {requiereDireccion && faltaDireccion
                    ? "Seleccioná la dirección del ajuste para calcular el stock resultante."
                    : "Ingresá una cantidad válida para ver el stock resultante."}
                </p>
              ) : (
                <p className={`mt-1 font-semibold ${resultadoNegativo ? "text-red-700" : "text-slate-900"}`}>
                  {formatearCantidad(stockResultante)}
                </p>
              )}
              {resultadoNegativo ? (
                <p className="mt-2 text-sm text-red-700" role="alert">El stock no puede quedar negativo.</p>
              ) : null}
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
              <Link
                href={variante ? `/stock/detalle?id=${variante.producto.id}` : "/stock"}
                className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                Cancelar
              </Link>
              <button
                type="submit"
                disabled={saving || resultadoNegativo || (requiereDireccion && faltaDireccion) || !variante}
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

export default function StockMovimientoPage() {
  return (
    <Suspense
      fallback={
        <main className="p-6">
          <p className="text-sm text-slate-600" role="status" aria-live="polite">Cargando...</p>
        </main>
      }
    >
      <StockMovimientoContent />
    </Suspense>
  );
}
