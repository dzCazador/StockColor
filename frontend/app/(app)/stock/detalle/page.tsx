"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Dialog } from "radix-ui";
import { ArrowLeft, PackagePlus, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../../services/api";
import { esIdValido } from "../../../services/clientas";
import { formatearCantidad, formatearMoneda } from "../../../services/format";
import {
  actualizarProducto,
  actualizarVariante,
  CATEGORIAS_PRODUCTO,
  crearVariante,
  etiquetaCategoria,
  etiquetaMotivoMovimientoStock,
  etiquetaTipoMovimientoStock,
  etiquetaVariante,
  listarMovimientosDeVariante,
  obtenerProducto,
  type CategoriaProducto,
  type MovimientoStock,
  type Paginacion,
  type Producto,
  type Variante,
} from "../../../services/stock";

const LIMITE_MOVIMIENTOS = 20;

function parseId(value: string | null): string | null {
  return esIdValido(value) ? value.trim() : null;
}

function rangoTexto(meta: Paginacion, cantidad: number): string {
  if (meta.total === 0 || cantidad === 0) return "Mostrando 0 de 0";
  const desde = meta.offset + 1;
  const hasta = meta.offset + cantidad;
  return `Mostrando ${desde}–${hasta} de ${meta.total}`;
}

function aEnteroNoNegativo(valor: string): number | null {
  const texto = valor.trim();
  if (!texto) return null;
  if (!/^\d+$/.test(texto)) return null;
  const numero = Number(texto);
  if (!Number.isSafeInteger(numero) || numero < 0) return null;
  return numero;
}

function aEntero(valor: string): number | null {
  const texto = valor.trim();
  if (!texto) return null;
  if (!/^-?\d+$/.test(texto)) return null;
  const numero = Number(texto);
  if (!Number.isSafeInteger(numero)) return null;
  return numero;
}

function aPrecio(valor: string): number | null {
  const texto = valor.trim();
  if (!texto) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(texto)) return null;
  const numero = Number(texto);
  if (!Number.isFinite(numero) || numero <= 0) return null;
  return numero;
}

function precioParaInput(precio: string): string {
  const numero = Number(precio);
  if (!Number.isFinite(numero) || numero <= 0) return "";
  return String(numero);
}

function signoCantidad(cantidad: number): string {
  if (!Number.isFinite(cantidad)) return formatearCantidad(cantidad);
  const texto = formatearCantidad(Math.abs(cantidad));
  if (cantidad > 0) return `+${texto}`;
  if (cantidad < 0) return `-${texto}`;
  return texto;
}

const formateadorFechaHoraStock = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatearFechaHoraStock(fecha: string): string {
  const date = new Date(fecha);
  return Number.isNaN(date.getTime()) ? fecha : formateadorFechaHoraStock.format(date);
}

type ModoVariante = "COLOR" | "VOLUMEN" | "SIMPLE";

type NuevaVarianteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  producto: Producto;
  onCreated: () => void;
};

function NuevaVarianteDialog({ open, onOpenChange, producto, onCreated }: NuevaVarianteDialogProps) {
  const [modo, setModo] = useState<ModoVariante>("COLOR");
  const [color, setColor] = useState("");
  const [volumen, setVolumen] = useState("");
  const [sku, setSku] = useState("");
  const [stockDeseado, setStockDeseado] = useState("0");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ color?: string; volumen?: string; stockDeseado?: string }>({});

  function reset(): void {
    setModo("COLOR");
    setColor("");
    setVolumen("");
    setSku("");
    setStockDeseado("0");
    setError(null);
    setFieldErrors({});
  }

  function handleOpenChange(next: boolean): void {
    if (!next) reset();
    onOpenChange(next);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nextErrors: { color?: string; volumen?: string; stockDeseado?: string } = {};
    const colorLimpio = color.trim();
    const volumenNumero = volumen.trim() ? Number(volumen.trim()) : null;
    const stockDeseadoNumero = aEnteroNoNegativo(stockDeseado);
    if (modo === "COLOR" && !colorLimpio) nextErrors.color = "El color es obligatorio.";
    if (modo === "VOLUMEN") {
      if (!volumen.trim()) nextErrors.volumen = "El volumen es obligatorio.";
      else if (volumenNumero === null || !Number.isFinite(volumenNumero) || volumenNumero <= 0) nextErrors.volumen = "Ingresá un volumen mayor a 0.";
    }
    if (stockDeseadoNumero === null) nextErrors.stockDeseado = "Ingresá un stock deseado entero mayor o igual a 0.";
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || stockDeseadoNumero === null) return;

    setSaving(true);
    setError(null);
    try {
      await crearVariante(producto.id, {
        ...(modo === "COLOR" ? { color: colorLimpio } : {}),
        ...(modo === "VOLUMEN" && volumenNumero !== null ? { volumen: volumenNumero } : {}),
        ...(sku.trim() ? { sku: sku.trim() } : {}),
        stockDeseado: stockDeseadoNumero,
      });
      toast.success("Variante creada.");
      reset();
      onOpenChange(false);
      onCreated();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo crear la variante.";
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
              <Dialog.Title className="text-lg font-semibold text-slate-900">Nueva variante</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-600">
                {producto.nombre}{producto.marca ? ` (${producto.marca})` : ""}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="inline-flex rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400" aria-label="Cerrar">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <form className="mt-5 space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            {error ? <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
            <fieldset>
              <legend className="block text-sm font-medium text-slate-700">Tipo de variante</legend>
              <p className="mt-1 text-sm text-slate-500">Color y volumen son excluyentes. Si no aplica ninguno, elegí “Simple”.</p>
              <div className="mt-3 flex flex-wrap gap-4">
                {([
                  { value: "COLOR", label: "Color" },
                  { value: "VOLUMEN", label: "Volumen" },
                  { value: "SIMPLE", label: "Simple" },
                ] as const).map((opcion) => (
                  <label key={opcion.value} className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input type="radio" name="modo-variante-detalle" value={opcion.value} checked={modo === opcion.value} onChange={() => { setModo(opcion.value); setFieldErrors({}); }} className="h-4 w-4 border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400" />
                    {opcion.label}
                  </label>
                ))}
              </div>
            </fieldset>
            {modo === "COLOR" ? (
              <div>
                <label htmlFor="dv-color" className="block text-sm font-medium text-slate-700">Color <span className="text-red-600">*</span></label>
                <input id="dv-color" type="text" value={color} onChange={(e) => setColor(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                {fieldErrors.color ? <p className="mt-1 text-sm text-red-600">{fieldErrors.color}</p> : null}
              </div>
            ) : null}
            {modo === "VOLUMEN" ? (
              <div>
                <label htmlFor="dv-volumen" className="block text-sm font-medium text-slate-700">Volumen <span className="text-red-600">*</span></label>
                <input id="dv-volumen" type="number" min="0.01" step="0.01" value={volumen} onChange={(e) => setVolumen(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                {fieldErrors.volumen ? <p className="mt-1 text-sm text-red-600">{fieldErrors.volumen}</p> : null}
              </div>
            ) : null}
            <div>
              <label htmlFor="dv-sku" className="block text-sm font-medium text-slate-700">SKU <span className="font-normal text-slate-500">(opcional)</span></label>
              <input id="dv-sku" type="text" value={sku} onChange={(e) => setSku(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
            </div>
            <div>
              <label htmlFor="dv-stock-deseado" className="block text-sm font-medium text-slate-700">Stock deseado</label>
              <input id="dv-stock-deseado" type="number" min="0" step={1} value={stockDeseado} onChange={(e) => setStockDeseado(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
              {fieldErrors.stockDeseado ? <p className="mt-1 text-sm text-red-600">{fieldErrors.stockDeseado}</p> : null}
              <p className="mt-1 text-xs text-slate-500">El stock actual inicial es 0. Cargá el stock real con un movimiento de entrada.</p>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Dialog.Close asChild>
                <button type="button" disabled={saving} className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">Cancelar</button>
              </Dialog.Close>
              <button type="submit" disabled={saving} className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
                {saving ? "Guardando..." : "Crear variante"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type EditarVarianteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variante: Variante | null;
  onSaved: () => void;
};

function EditarVarianteDialog({ open, onOpenChange, variante, onSaved }: EditarVarianteDialogProps) {
  const [stockActual, setStockActual] = useState(String(variante?.stockActual ?? 0));
  const [stockDeseado, setStockDeseado] = useState(String(variante?.stockDeseado ?? 0));
  const [sku, setSku] = useState(variante?.sku ?? "");
  const [activo, setActivo] = useState(variante?.activo ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ stockActual?: string; stockDeseado?: string }>({});

  useEffect(() => {
    if (!open || !variante) return;
    setStockActual(String(variante.stockActual ?? 0));
    setStockDeseado(String(variante.stockDeseado ?? 0));
    setSku(variante.sku ?? "");
    setActivo(variante.activo ?? true);
    setError(null);
    setFieldErrors({});
  }, [open, variante]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!variante) return;
    const stockActualNumero = aEntero(stockActual);
    const stockDeseadoNumero = aEnteroNoNegativo(stockDeseado);
    const nextErrors: { stockActual?: string; stockDeseado?: string } = {};
    if (stockActualNumero === null) nextErrors.stockActual = "Ingresá un stock actual entero (puede ser negativo).";
    if (stockDeseadoNumero === null) nextErrors.stockDeseado = "Ingresá un stock deseado entero mayor o igual a 0.";
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || stockActualNumero === null || stockDeseadoNumero === null) return;

    setSaving(true);
    setError(null);
    try {
      await actualizarVariante(variante.id, { stockActual: stockActualNumero, stockDeseado: stockDeseadoNumero, activo, sku: sku.trim() ? sku.trim() : null });
      toast.success("Variante actualizada.");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo actualizar la variante.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-900/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border border-slate-200 bg-white p-6 shadow-lg focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-semibold text-slate-900">Editar variante</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-600">
                {variante ? etiquetaVariante(variante) : "Actualizá la variante."}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="inline-flex rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400" aria-label="Cerrar">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <form className="mt-5 space-y-4" onSubmit={(e) => void handleSubmit(e)}>
            {error ? <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
            <div>
              <label htmlFor="ev-stock-actual" className="block text-sm font-medium text-slate-700">Stock actual</label>
              <input id="ev-stock-actual" type="number" step={1} value={stockActual} onChange={(e) => setStockActual(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
              {fieldErrors.stockActual ? <p className="mt-1 text-sm text-red-600">{fieldErrors.stockActual}</p> : null}
            </div>
            <div>
              <label htmlFor="ev-stock-deseado" className="block text-sm font-medium text-slate-700">Stock deseado</label>
              <input id="ev-stock-deseado" type="number" min="0" step={1} value={stockDeseado} onChange={(e) => setStockDeseado(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
              {fieldErrors.stockDeseado ? <p className="mt-1 text-sm text-red-600">{fieldErrors.stockDeseado}</p> : null}
            </div>
            <div>
              <label htmlFor="ev-sku" className="block text-sm font-medium text-slate-700">SKU <span className="font-normal text-slate-500">(opcional)</span></label>
              <input id="ev-sku" type="text" value={sku} onChange={(e) => setSku(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
            </div>
            <div className="flex items-center gap-2">
              <input id="ev-activo" type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400" />
              <label htmlFor="ev-activo" className="text-sm text-slate-700">Variante activa</label>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Dialog.Close asChild>
                <button type="button" disabled={saving} className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">Cancelar</button>
              </Dialog.Close>
              <button type="submit" disabled={saving} className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
                {saving ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function StockDetalleContent() {
  const searchParams = useSearchParams();
  const productoId = parseId(searchParams.get("id"));

  const [producto, setProducto] = useState<Producto | null>(null);
  const [loading, setLoading] = useState(productoId !== null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [editandoProducto, setEditandoProducto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [marca, setMarca] = useState("");
  const [categoria, setCategoria] = useState<CategoriaProducto>("OTRO");
  const [precio, setPrecio] = useState("");
  const [activoProducto, setActivoProducto] = useState(true);
  const [guardandoProducto, setGuardandoProducto] = useState(false);
  const [errorProducto, setErrorProducto] = useState<string | null>(null);
  const [errorPrecio, setErrorPrecio] = useState<string | null>(null);

  const [nuevaVarianteOpen, setNuevaVarianteOpen] = useState(false);
  const [varianteAEditar, setVarianteAEditar] = useState<Variante | null>(null);

  const [varianteSeleccionadaId, setVarianteSeleccionadaId] = useState<string>("");
  const [movimientos, setMovimientos] = useState<MovimientoStock[]>([]);
  const [movMeta, setMovMeta] = useState<Paginacion>({ total: 0, limit: LIMITE_MOVIMIENTOS, offset: 0 });
  const [movOffset, setMovOffset] = useState(0);
  const [movReloadTick, setMovReloadTick] = useState(0);
  const [movLoading, setMovLoading] = useState(false);
  const [movError, setMovError] = useState<string | null>(null);

  const cargarProducto = useCallback(async (id: string): Promise<Producto> => {
    return obtenerProducto(id);
  }, []);

  useEffect(() => {
    if (productoId === null) return;
    let active = true;
    void (async () => {
      try {
        const data = await cargarProducto(productoId);
        if (!active) return;
        setProducto(data);
        setNombre(data.nombre);
        setMarca(data.marca ?? "");
        setCategoria(data.categoria);
        setPrecio(precioParaInput(data.precio));
        setActivoProducto(data.activo);
        setError(null);
        setErrorPrecio(null);
        setNotFound(false);
        setVarianteSeleccionadaId((prev) => {
          if (prev && data.variantes.some((v) => v.id === prev)) return prev;
          return data.variantes[0]?.id ?? "";
        });
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setProducto(null);
          setError(null);
        } else {
          const message = err instanceof ApiError ? err.message : "No se pudo cargar el producto.";
          setError(message);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [productoId, reloadTick, cargarProducto]);

  useEffect(() => {
    if (!varianteSeleccionadaId) return;
    let active = true;
    void (async () => {
      try {
        const result = await listarMovimientosDeVariante(varianteSeleccionadaId, {
          limit: LIMITE_MOVIMIENTOS,
          offset: movOffset,
        });
        if (!active) return;
        setMovimientos(result.data);
        setMovMeta(result.meta);
        setMovError(null);
      } catch (err) {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "No se pudieron cargar los movimientos.";
        setMovError(message);
        setMovimientos([]);
        setMovMeta({ total: 0, limit: LIMITE_MOVIMIENTOS, offset: movOffset });
      } finally {
        if (active) setMovLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [varianteSeleccionadaId, movOffset, reloadTick, movReloadTick]);

  function refrescar(): void {
    setLoading(true);
    setError(null);
    setReloadTick((n) => n + 1);
  }

  async function handleGuardarProducto(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!producto) return;
    const nombreLimpio = nombre.trim();
    const precioNumero = aPrecio(precio);
    if (!nombreLimpio) {
      setErrorProducto("El nombre es obligatorio.");
      return;
    }
    if (!precio.trim()) {
      setErrorPrecio("El precio es obligatorio.");
      return;
    }
    if (precioNumero === null) {
      setErrorPrecio("Ingresá un precio mayor a 0 con hasta 2 decimales.");
      return;
    }
    setGuardandoProducto(true);
    setErrorProducto(null);
    setErrorPrecio(null);
    try {
      const actualizado = await actualizarProducto(producto.id, {
        nombre: nombreLimpio,
        marca: marca.trim() ? marca.trim() : null,
        categoria,
        activo: activoProducto,
        precio: precioNumero,
      });
      setProducto(actualizado);
      setEditandoProducto(false);
      toast.success("Producto actualizado.");
      refrescar();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo actualizar el producto.";
      setErrorProducto(message);
      toast.error(message);
    } finally {
      setGuardandoProducto(false);
    }
  }

  if (productoId === null) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <Link href="/stock" className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a stock
          </Link>
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
            <p className="text-sm text-slate-700">No se seleccionó ningún producto.</p>
          </div>
        </div>
      </main>
    );
  }

  if (loading && !producto && !error && !notFound) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm text-slate-600" role="status" aria-live="polite">Cargando producto...</p>
        </div>
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <Link href="/stock" className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a stock
          </Link>
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-6">
            <h1 className="text-lg font-semibold text-red-800">Producto no encontrado</h1>
            <p className="mt-2 text-sm text-red-700">El producto que buscás no existe o no está disponible.</p>
          </div>
        </div>
      </main>
    );
  }

  if (error && !producto) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-7xl">
          <Link href="/stock" className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a stock
          </Link>
          <div className="mt-6 rounded-lg border border-slate-200 bg-white p-6">
            <p className="text-sm text-red-700" role="alert">{error}</p>
            <button type="button" onClick={refrescar} className="mt-3 inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400">
              Reintentar
            </button>
          </div>
        </div>
      </main>
    );
  }

  const varianteSeleccionada = producto?.variantes.find((v) => v.id === varianteSeleccionadaId) ?? null;
  const puedeAnterior = movOffset > 0;
  const puedeSiguiente = movOffset + movimientos.length < movMeta.total;

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <Link href="/stock" className="inline-flex items-center gap-2 rounded text-sm font-medium text-slate-600 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver a stock
          </Link>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-semibold text-slate-900">{producto?.nombre ?? "Detalle de producto"}</h1>
                {producto ? (
                  <span className={["inline-flex rounded-full px-2.5 py-1 text-xs font-medium", producto.activo ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200" : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200"].join(" ")}>
                    {producto.activo ? "Activo" : "Inactivo"}
                  </span>
                ) : null}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                <span>Marca: {producto?.marca || "—"}</span>
                <span>Categoría: {producto ? etiquetaCategoria(producto.categoria) : "—"}</span>
                <span>Precio: {producto ? formatearMoneda(producto.precio) : "—"}</span>
              </div>
            </div>

            {producto ? (
              <button
                type="button"
                onClick={() => {
                  setNombre(producto.nombre);
                  setMarca(producto.marca ?? "");
                  setCategoria(producto.categoria);
                  setPrecio(precioParaInput(producto.precio));
                  setActivoProducto(producto.activo);
                  setErrorProducto(null);
                  setErrorPrecio(null);
                  setEditandoProducto((prev) => !prev);
                }}
                className="inline-flex items-center justify-center gap-2 self-start rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                {editandoProducto ? "Cerrar edición" : "Editar producto"}
              </button>
            ) : null}
          </div>
        </header>

        {editandoProducto && producto ? (
          <section className="mb-6 rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">Editar producto</h2>
            <form className="mt-4 space-y-4" onSubmit={(e) => void handleGuardarProducto(e)}>
              {errorProducto ? <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{errorProducto}</p> : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ep-nombre" className="block text-sm font-medium text-slate-700">Nombre <span className="text-red-600">*</span></label>
                  <input id="ep-nombre" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                </div>
                <div>
                  <label htmlFor="ep-marca" className="block text-sm font-medium text-slate-700">Marca</label>
                  <input id="ep-marca" type="text" value={marca} onChange={(e) => setMarca(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                </div>
                <div>
                  <label htmlFor="ep-categoria" className="block text-sm font-medium text-slate-700">Categoría</label>
                  <select id="ep-categoria" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaProducto)} className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400">
                    {CATEGORIAS_PRODUCTO.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ep-precio" className="block text-sm font-medium text-slate-700">Precio <span className="text-red-600">*</span></label>
                  <input
                    id="ep-precio"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={precio}
                    onChange={(e) => setPrecio(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    aria-invalid={errorPrecio ? "true" : "false"}
                  />
                  {errorPrecio ? <p className="mt-1 text-sm text-red-600">{errorPrecio}</p> : null}
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={activoProducto} onChange={(e) => setActivoProducto(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400" />
                    Producto activo
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setEditandoProducto(false)} className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400">
                  Cancelar
                </button>
                <button type="submit" disabled={guardandoProducto} className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60">
                  {guardandoProducto ? "Guardando..." : "Guardar producto"}
                </button>
              </div>
            </form>
          </section>
        ) : null}

        <section className="mb-6 rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Variantes</h2>
              <p className="mt-1 text-sm text-slate-600">Stock actual, deseado y faltante por variante.</p>
            </div>
            {producto ? (
              <button
                type="button"
                onClick={() => setNuevaVarianteOpen(true)}
                className="inline-flex items-center justify-center gap-2 self-start rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                <PackagePlus className="h-4 w-4" aria-hidden="true" />
                Nueva variante
              </button>
            ) : null}
          </div>

          {!producto || producto.variantes.length === 0 ? (
            <div className="p-6">
              <p className="text-sm text-slate-700">Este producto todavía no tiene variantes.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Variante</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-slate-700">SKU</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Stock actual</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Stock deseado</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Faltante</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Estado</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {producto.variantes.map((variante) => {
                    const hayFaltante = variante.faltante > 0;
                    return (
                      <tr key={variante.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-slate-900">{etiquetaVariante(variante)}</td>
                        <td className="px-4 py-3 text-slate-700">{variante.sku ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-900">{formatearCantidad(variante.stockActual)}</td>
                        <td className="px-4 py-3 text-slate-700">{formatearCantidad(variante.stockDeseado)}</td>
                        <td className="px-4 py-3">
                          <span className={hayFaltante ? "font-medium text-amber-700" : "text-slate-700"}>{formatearCantidad(variante.faltante)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={["inline-flex rounded-full px-2.5 py-1 text-xs font-medium", variante.activo ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200" : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200"].join(" ")}>
                            {variante.activo ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href={`/stock/movimiento?varianteId=${variante.id}`} className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400">
                              Movimiento
                            </Link>
                            <button type="button" onClick={() => setVarianteAEditar(variante)} className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400">
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMovLoading(true);
                                setMovError(null);
                                setMovimientos([]);
                                setVarianteSeleccionadaId(variante.id);
                                setMovOffset(0);
                                setMovReloadTick((n) => n + 1);
                              }}
                              className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                            >
                              Ver movimientos
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Movimientos de stock</h2>
              <p className="mt-1 text-sm text-slate-600">Historial por variante.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div>
                <label htmlFor="mov-variante" className="block text-sm font-medium text-slate-700">Variante</label>
                <select
                  id="mov-variante"
                  value={varianteSeleccionadaId}
                  onChange={(e) => {
                    setMovLoading(true);
                    setMovError(null);
                    setMovimientos([]);
                    setVarianteSeleccionadaId(e.target.value);
                    setMovOffset(0);
                  }}
                  disabled={!producto || producto.variantes.length === 0}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:bg-slate-100 sm:w-72"
                >
                  {!producto || producto.variantes.length === 0 ? <option value="">Sin variantes</option> : null}
                  {producto?.variantes.map((variante) => (
                    <option key={variante.id} value={variante.id}>
                      {etiquetaVariante(variante)}
                    </option>
                  ))}
                </select>
              </div>
              {varianteSeleccionadaId ? (
                <Link
                  href={`/stock/movimiento?varianteId=${varianteSeleccionadaId}`}
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Registrar movimiento
                </Link>
              ) : null}
            </div>
          </div>

          {movLoading ? (
            <div className="p-6">
              <p className="text-sm text-slate-600" role="status" aria-live="polite">Cargando movimientos...</p>
            </div>
          ) : movError ? (
            <div className="p-6">
              <p className="text-sm text-red-700" role="alert">{movError}</p>
              <button type="button" onClick={() => { setMovOffset(0); refrescar(); }} className="mt-3 inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400">
                Reintentar
              </button>
            </div>
          ) : !varianteSeleccionada ? (
            <div className="p-6">
              <p className="text-sm text-slate-700">Seleccioná una variante para ver sus movimientos.</p>
            </div>
          ) : movimientos.length === 0 ? (
            <div className="p-6">
              <p className="text-sm text-slate-700">Esta variante todavía no tiene movimientos.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Fecha</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Tipo</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Cantidad</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Motivo</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Comprobante</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Nota</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {movimientos.map((mov) => (
                      <tr key={mov.id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatearFechaHoraStock(mov.creadoEn)}</td>
                        <td className="px-4 py-3 text-slate-700">{etiquetaTipoMovimientoStock(mov.tipo)}</td>
                        <td className={`whitespace-nowrap px-4 py-3 font-medium ${mov.cantidad < 0 ? "text-red-700" : mov.cantidad > 0 ? "text-emerald-700" : "text-slate-700"}`}>
                          {signoCantidad(mov.cantidad)}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{etiquetaMotivoMovimientoStock(mov.motivo)}</td>
                        <td className="px-4 py-3 text-slate-700">{mov.comprobanteId ?? "—"}</td>
                        <td className="px-4 py-3 text-slate-700">{mov.nota ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-600">{rangoTexto(movMeta, movimientos.length)}</p>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => { setMovLoading(true); setMovError(null); setMovOffset((prev) => Math.max(0, prev - LIMITE_MOVIMIENTOS)); }} disabled={!puedeAnterior} className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                    Anterior
                  </button>
                  <button type="button" onClick={() => { setMovLoading(true); setMovError(null); setMovOffset((prev) => prev + LIMITE_MOVIMIENTOS); }} disabled={!puedeSiguiente} className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                    Siguiente
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {producto ? (
        <NuevaVarianteDialog
          open={nuevaVarianteOpen}
          onOpenChange={setNuevaVarianteOpen}
          producto={producto}
          onCreated={refrescar}
        />
      ) : null}
      <EditarVarianteDialog
        key={varianteAEditar?.id ?? "editar-variante"}
        open={varianteAEditar !== null}
        onOpenChange={(next) => {
          if (!next) setVarianteAEditar(null);
        }}
        variante={varianteAEditar}
        onSaved={refrescar}
      />
    </main>
  );
}

export default function StockDetallePage() {
  return (
    <Suspense
      fallback={
        <main className="p-6">
          <p className="text-sm text-slate-600" role="status" aria-live="polite">Cargando...</p>
        </main>
      }
    >
      <StockDetalleContent />
    </Suspense>
  );
}
