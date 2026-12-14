import { apiFetch, apiFetchEnvelope } from "./api";

export type ClientaListItem = {
  id: string;
  nombre: string;
  alias: string | null;
  telefono: string | null;
  activo: boolean;
  saldo: string;
  ultimoPagoAt: string | null;
  ultimaCompraAt: string | null;
  diasSinPago: number | null;
  diasDesdeUltimaCompra: number | null;
  pagoVencido: boolean;
};

export type ClientaDetalle = ClientaListItem & {
  creadoEn: string;
  actualizadoEn: string;
};

export type ClientaCreada = {
  id: string;
  nombre: string;
  alias: string | null;
  telefono: string | null;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
};

export type TipoMovimiento = "COMPRA" | "PAGO" | "AJUSTE";
export type DireccionAjuste = "SUMA" | "RESTA";
export type MedioPago = "EFECTIVO" | "TRANSFERENCIA" | "MERCADO_PAGO" | "TARJETA" | "OTRO";

export type Movimiento = {
  id: string;
  clienteId: string;
  fecha: string;
  tipo: TipoMovimiento;
  concepto: string;
  importe: string;
  saldo?: string;
  medioPago: string | null;
  origen: string;
  nota: string | null;
  creadoEn: string;
  anulacionDeId: string | null;
  contraasientoId: string | null;
  esContraasiento: boolean;
  anulado: boolean;
};

export type Paginacion = {
  total: number;
  limit: number;
  offset: number;
  saldoTotal?: string;
};

export type ListarClientasParams = {
  q?: string;
  activo?: boolean;
  conSaldo?: boolean;
  limit?: number;
  offset?: number;
};

export type CrearClientaInput = {
  nombre: string;
  alias?: string;
  telefono?: string;
};

export type ListarMovimientosParams = {
  limit?: number;
  offset?: number;
};

export type CrearMovimientoInput = {
  fecha?: string;
  tipo: TipoMovimiento;
  concepto: string;
  importe: number;
  medioPago?: MedioPago;
  direccion?: DireccionAjuste;
  nota?: string;
};

export type CrearMovimientoRespuesta = {
  movimiento: Movimiento;
  saldo: string;
};

export type AnularMovimientoRespuesta = {
  original: Movimiento;
  contraasiento: Movimiento;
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

export async function listarClientas(
  params: ListarClientasParams = {},
): Promise<{ data: ClientaListItem[]; meta: Paginacion }> {
  const query = buildQuery({
    q: params.q,
    activo: params.activo,
    conSaldo: params.conSaldo,
    limit: params.limit,
    offset: params.offset,
  });
  const { data, meta } = await apiFetchEnvelope<ClientaListItem[]>(`/api/clientas${query}`, {
    method: "GET",
  });
  return { data: data ?? [], meta: toPaginacion(meta) };
}

export async function crearClienta(input: CrearClientaInput): Promise<ClientaCreada> {
  return apiFetch<ClientaCreada>("/api/clientas", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function obtenerClienta(id: string): Promise<ClientaDetalle> {
  return apiFetch<ClientaDetalle>(`/api/clientas/${id}`, { method: "GET" });
}

export async function listarMovimientos(
  clienteId: string,
  params: ListarMovimientosParams = {},
): Promise<{ data: Movimiento[]; meta: Paginacion }> {
  const query = buildQuery({
    limit: params.limit,
    offset: params.offset,
  });
  const { data, meta } = await apiFetchEnvelope<Movimiento[]>(
    `/api/clientas/${clienteId}/movimientos${query}`,
    { method: "GET" },
  );
  return { data: data ?? [], meta: toPaginacion(meta) };
}

export async function crearMovimiento(
  clienteId: string,
  input: CrearMovimientoInput,
): Promise<CrearMovimientoRespuesta> {
  return apiFetch<CrearMovimientoRespuesta>(`/api/clientas/${clienteId}/movimientos`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function anularMovimiento(id: string, nota: string): Promise<AnularMovimientoRespuesta> {
  return apiFetch<AnularMovimientoRespuesta>(`/api/movimientos/${id}/anular`, {
    method: "POST",
    body: JSON.stringify({ nota }),
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esIdValido(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_RE.test(value.trim());
}
