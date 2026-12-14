import { apiFetchEnvelope } from "./api";
import type { Paginacion } from "./clientas";

export type ComprobanteItem = {
  id: string;
  orden: number;
  codigo: string | null;
  descripcion: string;
  tipoProducto: string | null;
  cantidad: string;
  valorUnitario: string;
  subtotal: string;
  descuento: string;
  total: string;
  varianteId: string | null;
};

export type Comprobante = {
  id: string;
  clienteId: string;
  cliente?: { id: string; nombre: string };
  fecha: string;
  numero: string | null;
  descripcion: string | null;
  total: string;
  estado: string;
  creadoEn: string;
  movimientoId: string | null;
  items: ComprobanteItem[];
};

export type ComprobanteListItem = {
  id: string;
  clienteId: string;
  fecha: string;
  numero: string | null;
  descripcion: string | null;
  total: string;
  estado: string;
  itemsCount: number;
  creadoEn: string;
};

export type CrearComprobanteInput = {
  fecha?: string;
  numero?: string;
  descripcion?: string;
  items: Array<{ varianteId: string; cantidad: number; valorUnitario: number }>;
};

export type CrearComprobanteRespuesta = {
  comprobante: Comprobante;
  saldo: string;
};

function toPaginacion(meta: unknown): Paginacion {
  if (meta && typeof meta === "object") {
    const m = meta as Record<string, unknown>;
    const total = typeof m.total === "number" ? m.total : 0;
    const limit = typeof m.limit === "number" ? m.limit : 20;
    const offset = typeof m.offset === "number" ? m.offset : 0;
    const saldoTotal = typeof m.saldoTotal === "string" ? m.saldoTotal : undefined;
    return { total, limit, offset, saldoTotal };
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

export async function crearComprobante(
  clienteId: string,
  input: CrearComprobanteInput,
): Promise<CrearComprobanteRespuesta> {
  const { data } = await apiFetchEnvelope<CrearComprobanteRespuesta>(
    `/api/clientas/${clienteId}/comprobantes`,
    { method: "POST", body: JSON.stringify(input) },
  );
  if (!data) throw new Error("Respuesta inválida");
  return data;
}

export async function listarComprobantes(
  clienteId: string,
  params: { limit?: number; offset?: number } = {},
): Promise<{ data: ComprobanteListItem[]; meta: Paginacion }> {
  const query = buildQuery({ limit: params.limit, offset: params.offset });
  const { data, meta } = await apiFetchEnvelope<ComprobanteListItem[]>(
    `/api/clientas/${clienteId}/comprobantes${query}`,
    { method: "GET" },
  );
  return { data: data ?? [], meta: toPaginacion(meta) };
}

export async function obtenerComprobante(id: string): Promise<Comprobante> {
  const { data } = await apiFetchEnvelope<Comprobante>(`/api/comprobantes/${id}`, { method: "GET" });
  if (!data) throw new Error("Respuesta inválida");
  return data;
}
