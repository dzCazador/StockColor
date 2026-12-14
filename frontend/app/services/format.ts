export function formatearMoneda(valor: string | number): string {
  const monto = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(monto)) {
    return String(valor);
  }
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(monto);
}

export function formatearFecha(fecha: string | null): string {
  if (!fecha) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!match) return fecha;
  const [, anio, mes, dia] = match;
  return `${dia}/${mes}/${anio}`;
}

export function etiquetaDias(dias: number | null): string {
  if (dias === null) return "Sin movimientos";
  if (dias === 0) return "Hoy";
  if (dias === 1) return "1 día";
  return `${dias} días`;
}

export function esSaldoAFavor(saldo: string): boolean {
  const monto = Number(saldo);
  return Number.isFinite(monto) && monto < 0;
}

export function formatearCantidad(valor: string | number): string {
  const monto = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(monto)) {
    return String(valor);
  }
  return new Intl.NumberFormat("es-AR", {
    maximumFractionDigits: 0,
  }).format(monto);
}
