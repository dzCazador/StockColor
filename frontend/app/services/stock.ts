import { apiFetch, apiFetchEnvelope, apiUrl, ApiError } from "./api";
import { clearSession, getExpiredSessionMessage, getSession } from "./session";

export type CategoriaProducto =
  | "TINTURA"
  | "OXIDANTE"
  | "DECOLORANTE"
  | "TRATAMIENTO"
  | "ACCESORIO"
  | "OTRO";
export type TipoMovimientoStock = "ENTRADA" | "SALIDA" | "AJUSTE";
export type MotivoMovimientoStock = "COMPRA_PROVEEDOR" | "VENTA" | "AJUSTE_INVENTARIO" | "DEVOLUCION" | "OTRO";
export type DireccionAjusteStock = "SUMA" | "RESTA";

export type Variante = {
  id: string;
  productoId: string;
  sku: string | null;
  color: string | null;
  volumen: number | null;
  stockActual: number;
  stockDeseado: number;
  faltante: number;
  activo: boolean;
};

export type Producto = {
  id: string;
  nombre: string;
  marca: string | null;
  categoria: CategoriaProducto;
  precio: string;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
  variantes: Variante[];
};

export type VarianteConProducto = Variante & {
  producto: {
    id: string;
    nombre: string;
    marca: string | null;
  };
};

export type MovimientoStock = {
  id: string;
  varianteId: string;
  tipo: TipoMovimientoStock;
  cantidad: number;
  motivo: MotivoMovimientoStock;
  comprobanteId: string | null;
  nota: string | null;
  creadoEn: string;
};

export type MovimientoStockConVariante = MovimientoStock & {
  variante: {
    id: string;
    color: string | null;
    volumen: number | null;
    producto: {
      id: string;
      nombre: string;
      marca: string | null;
    };
  };
};

export type Paginacion = {
  total: number;
  limit: number;
  offset: number;
};

export type ListarProductosParams = {
  q?: string;
  categoria?: CategoriaProducto;
  activo?: boolean;
  soloFaltante?: boolean;
  limit?: number;
  offset?: number;
};

export type CrearProductoInput = {
  nombre: string;
  marca?: string;
  categoria: CategoriaProducto;
  precio: number;
};

export type ActualizarProductoInput = {
  nombre?: string;
  marca?: string | null;
  categoria?: CategoriaProducto;
  activo?: boolean;
  precio?: number;
};

export type CrearVarianteInput = {
  color?: string;
  volumen?: number;
  sku?: string;
  stockDeseado?: number;
};

export type ActualizarVarianteInput = {
  stockActual?: number;
  stockDeseado?: number;
  activo?: boolean;
  sku?: string | null;
};

export type ListarMovimientosStockParams = {
  varianteId?: string;
  tipo?: TipoMovimientoStock;
  motivo?: MotivoMovimientoStock;
  desde?: string;
  hasta?: string;
  limit?: number;
  offset?: number;
};

export type CrearMovimientoStockInput = {
  varianteId: string;
  tipo: TipoMovimientoStock;
  cantidad: number;
  motivo: MotivoMovimientoStock;
  direccion?: DireccionAjusteStock;
  nota?: string;
};

export type CrearMovimientoStockRespuesta = {
  movimiento: MovimientoStock;
  variante: Variante;
};

export type ReposicionItem = {
  varianteId: string;
  productoId: string;
  producto: string;
  marca: string | null;
  categoria: CategoriaProducto;
  color: string | null;
  volumen: number | null;
  sku: string | null;
  stockActual: number;
  stockDeseado: number;
  faltante: number;
};

export type ListarReposicionParams = {
  marca?: string;
  categoria?: CategoriaProducto;
  limit?: number;
  offset?: number;
};

function toPaginacion(meta: unknown): Paginacion {
  if (meta && typeof meta === "object") {
    const m = meta as Record<string, unknown>;
    const total = typeof m.total === "number" ? m.total : 0;
    const limit = typeof m.limit === "number" ? m.limit : 20;
    const offset = typeof m.offset === "number" ? m.offset : 0;
    return { total, limit, offset };
  }
  return { total: 0, limit: 20, offset: 0 };
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export const CATEGORIAS_PRODUCTO: { value: CategoriaProducto; label: string }[] = [
  { value: "TINTURA", label: "Tintura" },
  { value: "OXIDANTE", label: "Oxidante" },
  { value: "DECOLORANTE", label: "Decolorante" },
  { value: "TRATAMIENTO", label: "Tratamiento" },
  { value: "ACCESORIO", label: "Accesorio" },
  { value: "OTRO", label: "Otro" },
];

export const TIPOS_MOVIMIENTO_STOCK: { value: TipoMovimientoStock; label: string }[] = [
  { value: "ENTRADA", label: "Entrada" },
  { value: "SALIDA", label: "Salida" },
  { value: "AJUSTE", label: "Ajuste" },
];

export const MOTIVOS_MOVIMIENTO_STOCK: { value: MotivoMovimientoStock; label: string }[] = [
  { value: "COMPRA_PROVEEDOR", label: "Compra a proveedor" },
  { value: "VENTA", label: "Venta" },
  { value: "AJUSTE_INVENTARIO", label: "Ajuste de inventario" },
  { value: "DEVOLUCION", label: "Devolución" },
  { value: "OTRO", label: "Otro" },
];

export function etiquetaCategoria(categoria: CategoriaProducto): string {
  return CATEGORIAS_PRODUCTO.find((item) => item.value === categoria)?.label ?? categoria;
}

export function etiquetaTipoMovimientoStock(tipo: TipoMovimientoStock): string {
  return TIPOS_MOVIMIENTO_STOCK.find((item) => item.value === tipo)?.label ?? tipo;
}

export function etiquetaMotivoMovimientoStock(motivo: MotivoMovimientoStock): string {
  return MOTIVOS_MOVIMIENTO_STOCK.find((item) => item.value === motivo)?.label ?? motivo;
}

export function etiquetaVariante(variante: { color: string | null; volumen: number | null }): string {
  const color = variante.color?.trim() || null;
  const volumen = variante.volumen;
  if (color && volumen !== null && volumen !== undefined) return `${color} ${volumen} vol`;
  if (color) return color;
  if (volumen !== null && volumen !== undefined) return `${volumen} vol`;
  return "único";
}

export { esIdValido } from "./clientas";

export async function listarProductos(
  params: ListarProductosParams = {},
): Promise<{ data: Producto[]; meta: Paginacion }> {
  const query = buildQuery({
    q: params.q,
    categoria: params.categoria,
    activo: params.activo,
    soloFaltante: params.soloFaltante,
    limit: params.limit,
    offset: params.offset,
  });
  const { data, meta } = await apiFetchEnvelope<Producto[]>(`/api/productos${query}`, {
    method: "GET",
  });
  return { data: data ?? [], meta: toPaginacion(meta) };
}

export async function obtenerProducto(id: string): Promise<Producto> {
  return apiFetch<Producto>(`/api/productos/${id}`, { method: "GET" });
}

export async function crearProducto(input: CrearProductoInput): Promise<Producto> {
  return apiFetch<Producto>("/api/productos", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function actualizarProducto(id: string, input: ActualizarProductoInput): Promise<Producto> {
  return apiFetch<Producto>(`/api/productos/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function crearVariante(productoId: string, input: CrearVarianteInput): Promise<Variante> {
  return apiFetch<Variante>(`/api/productos/${productoId}/variantes`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function actualizarVariante(id: string, input: ActualizarVarianteInput): Promise<Variante> {
  return apiFetch<Variante>(`/api/variantes/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function obtenerVariante(id: string): Promise<VarianteConProducto> {
  return apiFetch<VarianteConProducto>(`/api/variantes/${id}`, { method: "GET" });
}

export async function listarMovimientosDeVariante(
  varianteId: string,
  params: { limit?: number; offset?: number } = {},
): Promise<{ data: MovimientoStock[]; meta: Paginacion }> {
  const query = buildQuery({ limit: params.limit, offset: params.offset });
  const { data, meta } = await apiFetchEnvelope<MovimientoStock[]>(
    `/api/variantes/${varianteId}/movimientos${query}`,
    { method: "GET" },
  );
  return { data: data ?? [], meta: toPaginacion(meta) };
}

export async function listarMovimientosStock(
  params: ListarMovimientosStockParams = {},
): Promise<{ data: MovimientoStockConVariante[]; meta: Paginacion }> {
  const query = buildQuery({
    varianteId: params.varianteId,
    tipo: params.tipo,
    motivo: params.motivo,
    desde: params.desde,
    hasta: params.hasta,
    limit: params.limit,
    offset: params.offset,
  });
  const { data, meta } = await apiFetchEnvelope<MovimientoStockConVariante[]>(
    `/api/stock/movimientos${query}`,
    { method: "GET" },
  );
  return { data: data ?? [], meta: toPaginacion(meta) };
}

export async function crearMovimientoStock(
  input: CrearMovimientoStockInput,
): Promise<CrearMovimientoStockRespuesta> {
  return apiFetch<CrearMovimientoStockRespuesta>("/api/stock/movimientos", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function listarReposicion(
  params: ListarReposicionParams = {},
): Promise<{ data: ReposicionItem[]; meta: Paginacion }> {
  const query = buildQuery({
    marca: params.marca,
    categoria: params.categoria,
    limit: params.limit,
    offset: params.offset,
  });
  const { data, meta } = await apiFetchEnvelope<ReposicionItem[]>(`/api/reposicion${query}`, {
    method: "GET",
  });
  return { data: data ?? [], meta: toPaginacion(meta) };
}

function redirectToExpiredLogin(): never {
  clearSession();
  const message = getExpiredSessionMessage();
  const params = new URLSearchParams({ reason: "expired", message });
  if (typeof window !== "undefined") {
    // Hard navigation is intentional: this runs outside React (API layer) on 401.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?${params.toString()}`);
  }
  throw new ApiError(401, "UNAUTHENTICATED", message);
}

function obtenerNombreArchivo(contentDisposition: string | null): string {
  if (!contentDisposition) return "reposicion.csv";
  const match = /filename="?([^";]+)"?/i.exec(contentDisposition);
  const nombre = match?.[1]?.trim();
  return nombre ? nombre : "reposicion.csv";
}

export async function descargarReposicionCsv(params: ListarReposicionParams = {}): Promise<void> {
  const query = buildQuery({
    marca: params.marca,
    categoria: params.categoria,
  });

  const token = getSession()?.token ?? null;
  if (!token) {
    throw new ApiError(401, "UNAUTHENTICATED", "No hay una sesión activa.");
  }

  let response: Response;
  try {
    response = await fetch(apiUrl(`/api/reposicion/export${query}`), {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");
  }

  if (response.status === 401) {
    redirectToExpiredLogin();
  }

  if (!response.ok) {
    let code = "REQUEST_FAILED";
    let message = "No se pudo exportar la reposición.";
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        const payload = (await response.json()) as { code?: unknown; message?: unknown };
        if (typeof payload.code === "string" && payload.code) code = payload.code;
        if (typeof payload.message === "string" && payload.message.trim()) message = payload.message;
        if (Array.isArray(payload.message)) {
          const parts = payload.message.filter((part): part is string => typeof part === "string" && part.trim().length > 0);
          if (parts.length > 0) message = parts.join(". ");
        }
      } catch {
        // ignore parse error and keep generic message
      }
    }
    throw new ApiError(response.status, code, message);
  }

  if (typeof document === "undefined") return;

  const blob = await response.blob();
  const nombreArchivo = obtenerNombreArchivo(response.headers.get("content-disposition"));
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = nombreArchivo;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}
