import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AuditAction,
  LedgerEntryType,
  LedgerOrigin,
  Prisma,
  ReceiptStatus,
  StockMovementReason,
  StockMovementType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { hoyOperacion } from '../common/fechas.js';
import { CrearComprobanteDto } from './dto/crear-comprobante.dto.js';
import { ListarComprobantesDto } from './dto/listar-comprobantes.dto.js';

type ComprobanteConItems = Prisma.ReceiptGetPayload<{
  include: {
    items: true;
    cliente: { select: { id: true; nombre: true } };
    movimiento: { select: { id: true } };
  };
}>;

function formatearFecha(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function formatearDecimal(valor: Prisma.Decimal): string {
  return valor.toFixed(2);
}

function parsearFechaSoloDia(valor: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'La fecha debe tener formato YYYY-MM-DD',
    });
  }
  const [anioStr, mesStr, diaStr] = valor.split('-');
  const anio = Number(anioStr);
  const mes = Number(mesStr);
  const dia = Number(diaStr);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) {
    throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'La fecha no es válida' });
  }
  return fecha;
}

function describirVariante(nombre: string, color: string | null, volumen: number | null): string {
  if (color) return `${nombre} ${color}`;
  if (volumen !== null) return `${nombre} ${volumen} vol`;
  return nombre;
}

@Injectable()
export class ComprobantesService {
  constructor(private readonly prisma: PrismaService) {}

  async crear(clienteId: string, dto: CrearComprobanteDto, usuarioId: string) {
    await this.asegurarClientaExiste(clienteId);

    const fecha = dto.fecha ? parsearFechaSoloDia(dto.fecha) : hoyOperacion();
    const numero = dto.numero?.trim() || null;
    const descripcion = dto.descripcion?.trim() || null;

    const ids = dto.items.map((item) => item.varianteId);
    const variantes = await this.prisma.productVariant.findMany({
      where: { id: { in: ids } },
      include: { producto: { select: { id: true, nombre: true, categoria: true, activo: true } } },
    });
    const variantePorId = new Map(variantes.map((v) => [v.id, v]));

    const lineas = dto.items.map((item, index) => {
      const variante = variantePorId.get(item.varianteId);
      if (!variante) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Variante no encontrada' });
      if (!variante.activo || !variante.producto.activo) {
        throw new UnprocessableEntityException({ code: 'INVALID_VARIANT', message: 'La variante o el producto no está activo' });
      }
      if (!Number.isInteger(item.cantidad) || item.cantidad <= 0) {
        throw new UnprocessableEntityException({ code: 'INVALID_AMOUNT', message: 'La cantidad debe ser un entero mayor a 0' });
      }
      const valorUnitario = new Prisma.Decimal(item.valorUnitario);
      if (!valorUnitario.isFinite() || valorUnitario.lte(0) || valorUnitario.decimalPlaces() > 2) {
        throw new UnprocessableEntityException({ code: 'INVALID_AMOUNT', message: 'El precio unitario debe ser mayor a 0 y tener como máximo 2 decimales' });
      }
      const cantidad = item.cantidad;
      const subtotal = valorUnitario.mul(cantidad);
      return {
        orden: index + 1,
        varianteId: variante.id,
        codigo: variante.sku,
        descripcion: describirVariante(variante.producto.nombre, variante.color, variante.volumen),
        tipoProducto: variante.producto.categoria,
        cantidad: new Prisma.Decimal(cantidad),
        valorUnitario,
        subtotal,
        descuento: new Prisma.Decimal(0),
        total: subtotal,
        cantidadEntera: cantidad,
      };
    });

    const total = lineas.reduce((acc, l) => acc.add(l.total), new Prisma.Decimal(0));
    if (total.lte(0)) {
      throw new UnprocessableEntityException({ code: 'INVALID_AMOUNT', message: 'El total del comprobante debe ser mayor a 0' });
    }
    const conceptoLedger = descripcion || (numero ? `Compra remito ${numero}` : 'Compra según remito');

    const resultado = await this.prisma.$transaction(async (tx) => {
      for (const linea of lineas) {
        const actual = await tx.productVariant.findUnique({ where: { id: linea.varianteId }, select: { stockActual: true } });
        if (!actual) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Variante no encontrada' });
        if (actual.stockActual - linea.cantidadEntera < 0) {
          throw new ConflictException({ code: 'STOCK_INSUFICIENTE', message: 'El movimiento dejaría el stock en negativo' });
        }
      }

      const receipt = await tx.receipt.create({
        data: { clienteId, fecha, numero, descripcion, total, estado: ReceiptStatus.CONFIRMADO },
      });

      await tx.receiptItem.createMany({
        data: lineas.map((l) => ({
          comprobanteId: receipt.id,
          orden: l.orden,
          codigo: l.codigo,
          descripcion: l.descripcion,
          tipoProducto: l.tipoProducto,
          cantidad: l.cantidad,
          valorUnitario: l.valorUnitario,
          subtotal: l.subtotal,
          descuento: l.descuento,
          total: l.total,
          varianteId: l.varianteId,
        })),
      });

      const movimiento = await tx.ledgerEntry.create({
        data: {
          clienteId,
          fecha,
          tipo: LedgerEntryType.COMPRA,
          concepto: conceptoLedger,
          importe: total,
          medioPago: null,
          origen: LedgerOrigin.MANUAL,
          comprobanteId: receipt.id,
          nota: null,
          creadoPorId: usuarioId,
        },
      });

      for (const linea of lineas) {
        const stock = await tx.productVariant.update({
          where: { id: linea.varianteId },
          data: { stockActual: { decrement: linea.cantidadEntera } },
          select: { stockActual: true },
        });
        if (stock.stockActual < 0) {
          throw new ConflictException({ code: 'STOCK_INSUFICIENTE', message: 'El movimiento dejaría el stock en negativo' });
        }
        await tx.stockMovement.create({
          data: {
            varianteId: linea.varianteId,
            tipo: StockMovementType.SALIDA,
            cantidad: -linea.cantidadEntera,
            motivo: StockMovementReason.VENTA,
            comprobanteId: receipt.id,
            nota: null,
            creadoPorId: usuarioId,
          },
        });
      }

      await tx.auditLog.create({
        data: { usuarioId, accion: AuditAction.CREAR, entidad: 'Receipt', entidadId: receipt.id, detalle: { clienteId, total: formatearDecimal(total), items: lineas.length } },
      });
      await tx.auditLog.create({
        data: { usuarioId, accion: AuditAction.CREAR, entidad: 'LedgerEntry', entidadId: movimiento.id, detalle: { tipo: movimiento.tipo, importe: formatearDecimal(movimiento.importe), comprobanteId: receipt.id } },
      });

      const saldoAgregado = await tx.ledgerEntry.aggregate({ where: { clienteId }, _sum: { importe: true } });
      const saldo = saldoAgregado._sum.importe ?? new Prisma.Decimal(0);
      const completo = await tx.receipt.findUnique({
        where: { id: receipt.id },
        include: {
          items: { orderBy: { orden: 'asc' } },
          cliente: { select: { id: true, nombre: true } },
          movimiento: { select: { id: true } },
        },
      });
      return { comprobante: completo!, saldo };
    });

    return { comprobante: this.mapearComprobante(resultado.comprobante), saldo: formatearDecimal(resultado.saldo) };
  }

  async listarPorClienta(clienteId: string, dto: ListarComprobantesDto) {
    await this.asegurarClientaExiste(clienteId);
    const where = { clienteId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.receipt.findMany({
        where,
        orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }],
        skip: dto.offset,
        take: dto.limit,
        include: { _count: { select: { items: true } } },
      }),
      this.prisma.receipt.count({ where }),
    ]);
    return {
      data: items.map((r) => ({
        id: r.id,
        clienteId: r.clienteId,
        fecha: formatearFecha(r.fecha),
        numero: r.numero,
        descripcion: r.descripcion,
        total: formatearDecimal(r.total),
        estado: r.estado,
        itemsCount: r._count.items,
        creadoEn: r.creadoEn,
      })),
      meta: { total, limit: dto.limit, offset: dto.offset },
    };
  }

  async obtenerPorId(id: string) {
    const receipt = await this.prisma.receipt.findUnique({
      where: { id },
      include: {
        items: { orderBy: { orden: 'asc' } },
        cliente: { select: { id: true, nombre: true } },
        movimiento: { select: { id: true } },
      },
    });
    if (!receipt) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Comprobante no encontrado' });
    return this.mapearComprobante(receipt);
  }

  private mapearComprobante(receipt: ComprobanteConItems) {
    return {
      id: receipt.id,
      clienteId: receipt.clienteId,
      cliente: receipt.cliente,
      fecha: formatearFecha(receipt.fecha),
      numero: receipt.numero,
      descripcion: receipt.descripcion,
      total: formatearDecimal(receipt.total),
      estado: receipt.estado,
      creadoEn: receipt.creadoEn,
      movimientoId: receipt.movimiento?.id ?? null,
      items: receipt.items.map((item) => ({
        id: item.id,
        orden: item.orden,
        codigo: item.codigo,
        descripcion: item.descripcion,
        tipoProducto: item.tipoProducto,
        cantidad: item.cantidad.toFixed(2),
        valorUnitario: formatearDecimal(item.valorUnitario),
        subtotal: formatearDecimal(item.subtotal),
        descuento: formatearDecimal(item.descuento),
        total: formatearDecimal(item.total),
        varianteId: item.varianteId,
      })),
    };
  }

  private async asegurarClientaExiste(clienteId: string): Promise<void> {
    const clienta = await this.prisma.client.findUnique({ where: { id: clienteId }, select: { id: true } });
    if (!clienta) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Clienta no encontrada' });
  }
}
