"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { ArrowUpDown, PackagePlus, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "../../services/api";
import { formatearCantidad, formatearMoneda } from "../../services/format";
import {
  actualizarVariante,
  CATEGORIAS_PRODUCTO,
  crearProducto,
  crearVariante,
  etiquetaCategoria,
  etiquetaVariante,
  listarProductos,
  type CategoriaProducto,
  type Paginacion,
  type Producto,
  type Variante,
} from "../../services/stock";

type Filtros = {
  q: string;
  categoria: "" | CategoriaProducto;
  soloActivos: boolean;
  soloFaltante: boolean;
};

type VarianteFila = {
  producto: Producto;
  variante: Variante;
};

const FILTROS_INICIALES: Filtros = {
  q: "",
  categoria: "",
  soloActivos: true,
  soloFaltante: false,
};

const LIMITE = 20;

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
  if (!Number.isFinite(numero) || numero < 0) return null;
  return numero;
}

type NuevoProductoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
};

function NuevoProductoDialog({ open, onOpenChange, onCreated }: NuevoProductoDialogProps) {
  const [nombre, setNombre] = useState("");
  const [marca, setMarca] = useState("");
  const [categoria, setCategoria] = useState<CategoriaProducto | "">("");
  const [precio, setPrecio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ nombre?: string; categoria?: string; precio?: string }>({});

  function reset(): void {
    setNombre("");
    setMarca("");
    setCategoria("");
    setPrecio("");
    setError(null);
    setFieldErrors({});
  }

  function handleOpenChange(next: boolean): void {
    if (!next) reset();
    onOpenChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const nombreLimpio = nombre.trim();
    const marcaLimpia = marca.trim();
    const nextErrors: { nombre?: string; categoria?: string; precio?: string } = {};
    const precioNumero = aPrecio(precio);
    if (!nombreLimpio) nextErrors.nombre = "El nombre es obligatorio.";
    if (!categoria) nextErrors.categoria = "Seleccioná una categoría.";
    if (!precio.trim()) nextErrors.precio = "El precio es obligatorio.";
    else if (precioNumero === null) nextErrors.precio = "Ingresá un precio mayor a 0 con hasta 2 decimales.";
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !categoria || precioNumero === null) return;

    setSaving(true);
    setError(null);
    try {
      await crearProducto({
        nombre: nombreLimpio,
        categoria,
        precio: precioNumero,
        ...(marcaLimpia ? { marca: marcaLimpia } : {}),
      });
      toast.success("Producto creado.");
      reset();
      onOpenChange(false);
      onCreated();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "No se pudo crear el producto.";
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
              <Dialog.Title className="text-lg font-semibold text-slate-900">Nuevo producto</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-600">
                Cargá los datos base. Después podés agregar variantes.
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
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}

            <div>
              <label htmlFor="producto-nombre" className="block text-sm font-medium text-slate-700">
                Nombre <span className="text-red-600">*</span>
              </label>
              <input
                id="producto-nombre"
                type="text"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Ej: Tintura crema"
                aria-invalid={fieldErrors.nombre ? "true" : "false"}
              />
              {fieldErrors.nombre ? <p className="mt-1 text-sm text-red-600">{fieldErrors.nombre}</p> : null}
            </div>

            <div>
              <label htmlFor="producto-marca" className="block text-sm font-medium text-slate-700">
                Marca <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <input
                id="producto-marca"
                type="text"
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Ej: L'Oréal"
              />
            </div>

            <div>
              <label htmlFor="producto-categoria" className="block text-sm font-medium text-slate-700">
                Categoría <span className="text-red-600">*</span>
              </label>
              <select
                id="producto-categoria"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaProducto | "")}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                aria-invalid={fieldErrors.categoria ? "true" : "false"}
              >
                <option value="">Seleccionar...</option>
                {CATEGORIAS_PRODUCTO.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              {fieldErrors.categoria ? <p className="mt-1 text-sm text-red-600">{fieldErrors.categoria}</p> : null}
            </div>

            <div>
              <label htmlFor="producto-precio" className="block text-sm font-medium text-slate-700">
                Precio <span className="text-red-600">*</span>
              </label>
              <input
                id="producto-precio"
                type="number"
                step="0.01"
                min="0.01"
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Ej: 9400"
                aria-invalid={fieldErrors.precio ? "true" : "false"}
              />
              {fieldErrors.precio ? <p className="mt-1 text-sm text-red-600">{fieldErrors.precio}</p> : null}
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
                {saving ? "Guardando..." : "Crear producto"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type ModoVariante = "COLOR" | "VOLUMEN" | "SIMPLE";

type NuevaVarianteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  producto: Producto | null;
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!producto) return;

    const nextErrors: { color?: string; volumen?: string; stockDeseado?: string } = {};
    const colorLimpio = color.trim();
    const volumenNumero = volumen.trim() ? Number(volumen.trim()) : null;
    const stockDeseadoNumero = aEnteroNoNegativo(stockDeseado);

    if (modo === "COLOR" && !colorLimpio) {
      nextErrors.color = "El color es obligatorio.";
    }
    if (modo === "VOLUMEN") {
      if (!volumen.trim()) nextErrors.volumen = "El volumen es obligatorio.";
      else if (volumenNumero === null || !Number.isFinite(volumenNumero) || volumenNumero <= 0) {
        nextErrors.volumen = "Ingresá un volumen mayor a 0.";
      }
    }
    if (stockDeseadoNumero === null) {
      nextErrors.stockDeseado = "Ingresá un stock deseado entero mayor o igual a 0.";
    }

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
                {producto ? `Producto: ${producto.nombre}${producto.marca ? ` (${producto.marca})` : ""}` : "Seleccioná un producto."}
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
                    <input
                      type="radio"
                      name="modo-variante"
                      value={opcion.value}
                      checked={modo === opcion.value}
                      onChange={() => {
                        setModo(opcion.value);
                        setFieldErrors({});
                      }}
                      className="h-4 w-4 border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400"
                    />
                    {opcion.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {modo === "COLOR" ? (
              <div>
                <label htmlFor="variante-color" className="block text-sm font-medium text-slate-700">
                  Color <span className="text-red-600">*</span>
                </label>
                <input
                  id="variante-color"
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  placeholder="Ej: 7.1 Rubio ceniza"
                />
                {fieldErrors.color ? <p className="mt-1 text-sm text-red-600">{fieldErrors.color}</p> : null}
              </div>
            ) : null}

            {modo === "VOLUMEN" ? (
              <div>
                <label htmlFor="variante-volumen" className="block text-sm font-medium text-slate-700">
                  Volumen <span className="text-red-600">*</span>
                </label>
                <input
                  id="variante-volumen"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={volumen}
                  onChange={(e) => setVolumen(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  placeholder="Ej: 20"
                />
                {fieldErrors.volumen ? <p className="mt-1 text-sm text-red-600">{fieldErrors.volumen}</p> : null}
              </div>
            ) : null}

            <div>
              <label htmlFor="variante-sku" className="block text-sm font-medium text-slate-700">
                SKU <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <input
                id="variante-sku"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Código interno"
              />
            </div>

            <div>
              <label htmlFor="variante-stock-deseado" className="block text-sm font-medium text-slate-700">
                Stock deseado
              </label>
              <input
                id="variante-stock-deseado"
                type="number"
                min="0"
                step={1}
                value={stockDeseado}
                onChange={(e) => setStockDeseado(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
              {fieldErrors.stockDeseado ? <p className="mt-1 text-sm text-red-600">{fieldErrors.stockDeseado}</p> : null}
              <p className="mt-1 text-xs text-slate-500">El stock actual inicial es 0. Cargá el stock real con un movimiento de entrada.</p>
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
  producto: Producto | null;
  variante: Variante | null;
  onSaved: () => void;
};

function EditarVarianteDialog({ open, onOpenChange, producto, variante, onSaved }: EditarVarianteDialogProps) {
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

  function handleOpenChange(next: boolean): void {
    if (!next) {
      setError(null);
      setFieldErrors({});
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!variante) return;

    const stockActualNumero = aEntero(stockActual);
    const stockDeseadoNumero = aEnteroNoNegativo(stockDeseado);
    const nextErrors: { stockActual?: string; stockDeseado?: string } = {};
    if (stockActualNumero === null) {
      nextErrors.stockActual = "Ingresá un stock actual entero (puede ser negativo).";
    }
    if (stockDeseadoNumero === null) {
      nextErrors.stockDeseado = "Ingresá un stock deseado entero mayor o igual a 0.";
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || stockActualNumero === null || stockDeseadoNumero === null) return;

    setSaving(true);
    setError(null);
    try {
      await actualizarVariante(variante.id, {
        stockActual: stockActualNumero,
        stockDeseado: stockDeseadoNumero,
        activo,
        sku: sku.trim() ? sku.trim() : null,
      });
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
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-900/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border border-slate-200 bg-white p-6 shadow-lg focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-semibold text-slate-900">Editar variante</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-600">
                {producto && variante
                  ? `${producto.nombre} · ${etiquetaVariante(variante)}`
                  : "Actualizá los datos de la variante."}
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
            {error ? <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}

            <div>
              <label htmlFor="editar-stock-actual" className="block text-sm font-medium text-slate-700">
                Stock actual
              </label>
              <input
                id="editar-stock-actual"
                type="number"
                step={1}
                value={stockActual}
                onChange={(e) => setStockActual(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
              {fieldErrors.stockActual ? <p className="mt-1 text-sm text-red-600">{fieldErrors.stockActual}</p> : null}
            </div>

            <div>
              <label htmlFor="editar-stock-deseado" className="block text-sm font-medium text-slate-700">
                Stock deseado
              </label>
              <input
                id="editar-stock-deseado"
                type="number"
                min="0"
                step={1}
                value={stockDeseado}
                onChange={(e) => setStockDeseado(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
              {fieldErrors.stockDeseado ? <p className="mt-1 text-sm text-red-600">{fieldErrors.stockDeseado}</p> : null}
            </div>

            <div>
              <label htmlFor="editar-sku" className="block text-sm font-medium text-slate-700">
                SKU <span className="font-normal text-slate-500">(opcional)</span>
              </label>
              <input
                id="editar-sku"
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                placeholder="Código interno"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                id="editar-activo"
                type="checkbox"
                checked={activo}
                onChange={(e) => setActivo(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400"
              />
              <label htmlFor="editar-activo" className="text-sm text-slate-700">
                Variante activa
              </label>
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
                {saving ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function StockPage() {
  const [filtrosBorrador, setFiltrosBorrador] = useState<Filtros>(FILTROS_INICIALES);
  const [filtrosAplicados, setFiltrosAplicados] = useState<Filtros>(FILTROS_INICIALES);
  const [offset, setOffset] = useState(0);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [meta, setMeta] = useState<Paginacion>({ total: 0, limit: LIMITE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [nuevoProductoOpen, setNuevoProductoOpen] = useState(false);
  const [nuevaVarianteProducto, setNuevaVarianteProducto] = useState<Producto | null>(null);
  const [editarVariante, setEditarVariante] = useState<{ producto: Producto; variante: Variante } | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await listarProductos({
          q: filtrosAplicados.q.trim() || undefined,
          categoria: filtrosAplicados.categoria || undefined,
          activo: filtrosAplicados.soloActivos ? true : undefined,
          soloFaltante: filtrosAplicados.soloFaltante ? true : undefined,
          limit: LIMITE,
          offset,
        });
        if (!active) return;
        setProductos(result.data);
        setMeta(result.meta);
        setError(null);
      } catch (err) {
        if (!active) return;
        const message = err instanceof ApiError ? err.message : "No se pudieron cargar los productos.";
        setError(message);
        setProductos([]);
        setMeta({ total: 0, limit: LIMITE, offset });
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [filtrosAplicados, offset, reloadTick]);

  function handleBuscar(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setOffset(0);
    setFiltrosAplicados({ ...filtrosBorrador });
  }

  function handleCategoriaChange(value: "" | CategoriaProducto): void {
    const next = { ...filtrosBorrador, categoria: value };
    setFiltrosBorrador(next);
    setLoading(true);
    setError(null);
    setOffset(0);
    setFiltrosAplicados(next);
  }

  function handleSoloActivosChange(checked: boolean): void {
    const next = { ...filtrosBorrador, soloActivos: checked };
    setFiltrosBorrador(next);
    setLoading(true);
    setError(null);
    setOffset(0);
    setFiltrosAplicados(next);
  }

  function handleSoloFaltanteChange(checked: boolean): void {
    const next = { ...filtrosBorrador, soloFaltante: checked };
    setFiltrosBorrador(next);
    setLoading(true);
    setError(null);
    setOffset(0);
    setFiltrosAplicados(next);
  }

  function handleLimpiar(): void {
    setFiltrosBorrador(FILTROS_INICIALES);
    setFiltrosAplicados(FILTROS_INICIALES);
    setOffset(0);
    setLoading(true);
    setError(null);
  }

  function refrescar(): void {
    setLoading(true);
    setError(null);
    setReloadTick((n) => n + 1);
  }

  const filas: VarianteFila[] = productos.flatMap((producto) =>
    producto.variantes.map((variante) => ({ producto, variante })),
  );

  const hayFiltrosActivos =
    filtrosAplicados.q.trim().length > 0 ||
    filtrosAplicados.categoria !== "" ||
    !filtrosAplicados.soloActivos ||
    filtrosAplicados.soloFaltante;

  const puedeAnterior = offset > 0;
  const puedeSiguiente = offset + productos.length < meta.total;

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Stock</h1>
            <p className="mt-1 text-sm text-slate-600">
              Controlá el stock actual, el stock deseado y el faltante de cada variante.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/reposicion"
              className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              Reposición
            </Link>
            <button
              type="button"
              onClick={() => setNuevoProductoOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nuevo producto
            </button>
          </div>
        </header>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-4">
            <form className="flex flex-col gap-3 lg:flex-row lg:items-end" onSubmit={handleBuscar}>
              <div className="min-w-0 flex-1">
                <label htmlFor="stock-q" className="block text-sm font-medium text-slate-700">
                  Buscar
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="stock-q"
                    type="search"
                    value={filtrosBorrador.q}
                    onChange={(e) => setFiltrosBorrador((prev) => ({ ...prev, q: e.target.value }))}
                    className="block w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    placeholder="Producto, marca o SKU"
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

              <div className="w-full lg:w-52">
                <label htmlFor="stock-categoria" className="block text-sm font-medium text-slate-700">
                  Categoría
                </label>
                <select
                  id="stock-categoria"
                  value={filtrosBorrador.categoria}
                  onChange={(e) => handleCategoriaChange(e.target.value as "" | CategoriaProducto)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="">Todas</option>
                  {CATEGORIAS_PRODUCTO.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2 pb-2 lg:pb-0">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={filtrosBorrador.soloActivos}
                    onChange={(e) => handleSoloActivosChange(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400"
                  />
                  Solo activos
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={filtrosBorrador.soloFaltante}
                    onChange={(e) => handleSoloFaltanteChange(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-2 focus:ring-slate-400"
                  />
                  Solo con faltante
                </label>
              </div>

              <div className="pb-2 lg:pb-0">
                <button
                  type="button"
                  onClick={handleLimpiar}
                  className="inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  Limpiar
                </button>
              </div>
            </form>
          </div>

          {loading ? (
            <div className="p-6">
              <p className="text-sm text-slate-600" role="status" aria-live="polite">Cargando productos...</p>
            </div>
          ) : error ? (
            <div className="p-6">
              <p className="text-sm text-red-700" role="alert">{error}</p>
              <button
                type="button"
                onClick={refrescar}
                className="mt-3 inline-flex items-center justify-center rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                Reintentar
              </button>
            </div>
          ) : filas.length === 0 ? (
            <div className="p-6">
              <p className="text-sm text-slate-700">
                {hayFiltrosActivos ? "No hay resultados para esos filtros." : "Todavía no hay productos cargados."}
              </p>
              {!hayFiltrosActivos ? (
                <p className="mt-2 text-sm text-slate-500">Creá un producto y después agregale variantes.</p>
              ) : null}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Producto</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Marca</th>
                      <th scope="col" className="px-4 py-3 font-semibold text-slate-700">Precio</th>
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
                    {filas.map(({ producto, variante }) => {
                      const hayFaltante = variante.faltante > 0;
                      return (
                        <tr key={variante.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 text-slate-900">
                            <div className="font-medium">{producto.nombre}</div>
                            <div className="text-xs text-slate-500">{etiquetaCategoria(producto.categoria)}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{producto.marca ?? "—"}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-700">{formatearMoneda(producto.precio)}</td>
                          <td className="px-4 py-3 text-slate-700">{etiquetaVariante(variante)}</td>
                          <td className="px-4 py-3 text-slate-700">{variante.sku ?? "—"}</td>
                          <td className="px-4 py-3 text-slate-900">{formatearCantidad(variante.stockActual)}</td>
                          <td className="px-4 py-3 text-slate-700">{formatearCantidad(variante.stockDeseado)}</td>
                          <td className="px-4 py-3">
                            <span className={hayFaltante ? "font-medium text-amber-700" : "text-slate-700"}>
                              {formatearCantidad(variante.faltante)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={[
                                "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
                                variante.activo
                                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                                  : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200",
                              ].join(" ")}
                            >
                              {variante.activo ? "Activo" : "Inactivo"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/stock/detalle?id=${producto.id}`}
                                className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                              >
                                Detalle
                              </Link>
                              <Link
                                href={`/stock/movimiento?varianteId=${variante.id}`}
                                className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                              >
                                Movimiento
                              </Link>
                              <button
                                type="button"
                                onClick={() => setEditarVariante({ producto, variante })}
                                className="inline-flex items-center rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => setNuevaVarianteProducto(producto)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 hover:decoration-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                              >
                                <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                                Variante
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-600">{rangoTexto(meta, productos.length)} (productos)</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      setError(null);
                      setOffset((prev) => Math.max(0, prev - LIMITE));
                    }}
                    disabled={!puedeAnterior}
                    className="inline-flex items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      setError(null);
                      setOffset((prev) => prev + LIMITE);
                    }}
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

        {productos.length > 0 && filas.length === 0 && !loading && !error ? (
          <p className="mt-3 text-sm text-slate-500">
            Hay productos cargados, pero sin variantes visibles con los filtros actuales.
          </p>
        ) : null}
      </div>

      <NuevoProductoDialog
        open={nuevoProductoOpen}
        onOpenChange={setNuevoProductoOpen}
        onCreated={() => {
          setOffset(0);
          refrescar();
        }}
      />
      <NuevaVarianteDialog
        open={nuevaVarianteProducto !== null}
        onOpenChange={(next) => {
          if (!next) setNuevaVarianteProducto(null);
        }}
        producto={nuevaVarianteProducto}
        onCreated={refrescar}
      />
      <EditarVarianteDialog
        key={editarVariante?.variante.id ?? "editar-variante"}
        open={editarVariante !== null}
        onOpenChange={(next) => {
          if (!next) setEditarVariante(null);
        }}
        producto={editarVariante?.producto ?? null}
        variante={editarVariante?.variante ?? null}
        onSaved={refrescar}
      />
    </main>
  );
}
