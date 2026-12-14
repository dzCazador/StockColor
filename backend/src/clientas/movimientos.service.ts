import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditAction, LedgerEntryType, LedgerOrigin, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { hoyOperacion } from '../common/fechas.js';
import { AnularMovimientoDto } from './dto/anular-movimiento.dto.js';
import { CrearMovimientoDto } from './dto/crear-movimiento.dto.js';
import { ListarMovimientosDto } from './dto/listar-movimientos.dto.js';

type MovimientoConContraasiento = Prisma.LedgerEntryGetPayload<{
  include: { contraasiento: { select: { id: true } } };
}>;

function formatearFecha(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function formatearSaldo(valor: Prisma.Decimal): string {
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

  if (
    fecha.getUTCFullYear() !== anio ||
    fecha.getUTCMonth() !== mes - 1 ||
    fecha.getUTCDate() !== dia
  ) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'La fecha no es válida',
    });
  }

  return fecha;
}

function esErrorUnico(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function mapearMovimiento(movimiento: MovimientoConContraasiento, saldo?: Prisma.Decimal) {
  return {
    id: movimiento.id,
    clienteId: movimiento.clienteId,
    fecha: formatearFecha(movimiento.fecha),
    tipo: movimiento.tipo,
    concepto: movimiento.concepto,
    importe: movimiento.importe.toFixed(2),
    ...(saldo !== undefined ? { saldo: saldo.toFixed(2) } : {}),
    medioPago: movimiento.medioPago,
    origen: movimiento.origen,
    nota: movimiento.nota,
    creadoEn: movimiento.creadoEn,
    anulacionDeId: movimiento.anulacionDeId,
    contraasientoId: movimiento.contraasiento?.id ?? null,
    esContraasiento: movimiento.anulacionDeId !== null,
    anulado: movimiento.contraasiento !== null,
  };
}

@Injectable()
export class MovimientosService {
  constructor(private readonly prisma: PrismaService) {}

  async listarPorClienta(clienteId: string, dto: ListarMovimientosDto) {
    await this.asegurarClientaExiste(clienteId);

    const where: Prisma.LedgerEntryWhereInput = { clienteId };
    const [movimientosAsc, total] = await this.prisma.$transaction([
      this.prisma.ledgerEntry.findMany({
        where,
        orderBy: [{ fecha: 'asc' }, { creadoEn: 'asc' }],
        include: { contraasiento: { select: { id: true } } },
      }),
      this.prisma.ledgerEntry.count({ where }),
    ]);

    // Saldo corrido en orden cronológico (como en la planilla).
    let running = new Prisma.Decimal(0);
    const conSaldo = movimientosAsc.map((movimiento) => {
      running = running.add(movimiento.importe);
      return { movimiento, saldo: running };
    });

    // Se devuelve en orden desc (más reciente primero) para la UI.
    const pagina = conSaldo.reverse().slice(dto.offset, dto.offset + dto.limit);

    return {
      data: pagina.map(({ movimiento, saldo }) => mapearMovimiento(movimiento, saldo)),
      meta: { total, limit: dto.limit, offset: dto.offset },
    };
  }

  async crear(clienteId: string, dto: CrearMovimientoDto, usuarioId: string) {
    await this.asegurarClientaExiste(clienteId);

    const importe = this.validarImporte(dto.importe);
    this.validarReglasDeNegocio(dto);

    const fecha = dto.fecha ? parsearFechaSoloDia(dto.fecha) : hoyOperacion();
    const concepto = dto.concepto.trim();
    const nota = dto.nota?.trim() || null;

    if (dto.comprobanteId) {
      const comprobante = await this.prisma.receipt.findUnique({
        where: { id: dto.comprobanteId },
        select: { id: true },
      });
      if (!comprobante) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Comprobante no encontrado' });
      }
    }

    const importeFirmado = this.calcularImporteFirmado(dto.tipo, dto.direccion, importe);

    try {
      const resultado = await this.prisma.$transaction(async (tx) => {
        const movimiento = await tx.ledgerEntry.create({
          data: {
            clienteId,
            fecha,
            tipo: dto.tipo,
            concepto,
            importe: importeFirmado,
            medioPago: dto.medioPago ?? null,
            origen: LedgerOrigin.MANUAL,
            comprobanteId: dto.comprobanteId ?? null,
            nota,
            creadoPorId: usuarioId,
          },
          include: { contraasiento: { select: { id: true } } },
        });

        await tx.auditLog.create({
          data: {
            usuarioId,
            accion: AuditAction.CREAR,
            entidad: 'LedgerEntry',
            entidadId: movimiento.id,
            detalle: {
              tipo: movimiento.tipo,
              importe: movimiento.importe.toFixed(2),
            },
          },
        });

        const saldo = await this.obtenerSaldoCliente(tx, clienteId);
        return { movimiento, saldo };
      });

      return {
        movimiento: mapearMovimiento(resultado.movimiento),
        saldo: formatearSaldo(resultado.saldo),
      };
    } catch (error) {
      if (esErrorUnico(error)) {
        throw new UnprocessableEntityException({
          code: 'INVALID_MOVEMENT_STATE',
          message: 'El movimiento no se pudo crear por un conflicto de unicidad',
        });
      }
      throw error;
    }
  }

  async obtenerPorId(id: string) {
    const movimiento = await this.prisma.ledgerEntry.findUnique({
      where: { id },
      include: { contraasiento: { select: { id: true } } },
    });

    if (!movimiento) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Movimiento no encontrado' });
    }

    return mapearMovimiento(movimiento);
  }

  async anular(id: string, dto: AnularMovimientoDto, usuarioId: string) {
    const original = await this.prisma.ledgerEntry.findUnique({
      where: { id },
      include: { contraasiento: { select: { id: true } } },
    });

    if (!original) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Movimiento no encontrado' });
    }

    if (original.anulacionDeId !== null) {
      throw new UnprocessableEntityException({
        code: 'INVALID_MOVEMENT_STATE',
        message: 'No se puede anular un contraasiento',
      });
    }

    if (original.contraasiento !== null) {
      throw new ConflictException({
        code: 'MOVEMENT_ALREADY_VOIDED',
        message: 'El movimiento ya fue anulado',
      });
    }

    const nota = dto.nota.trim();
    if (nota.length === 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'La nota de anulación es obligatoria',
      });
    }

    try {
      const resultado = await this.prisma.$transaction(async (tx) => {
        const contraasiento = await tx.ledgerEntry.create({
          data: {
            clienteId: original.clienteId,
            fecha: hoyOperacion(),
            tipo: LedgerEntryType.AJUSTE,
            concepto: `Anulación: ${original.concepto}`,
            importe: original.importe.neg(),
            medioPago: null,
            origen: LedgerOrigin.MANUAL,
            comprobanteId: null,
            nota,
            anulacionDeId: original.id,
            creadoPorId: usuarioId,
          },
          include: { contraasiento: { select: { id: true } } },
        });

        await tx.auditLog.create({
          data: {
            usuarioId,
            accion: AuditAction.ELIMINAR,
            entidad: 'LedgerEntry',
            entidadId: original.id,
            detalle: {
              accion: 'ANULACION',
              contraasientoId: contraasiento.id,
              motivo: nota,
            },
          },
        });

        const saldo = await this.obtenerSaldoCliente(tx, original.clienteId);
        return { contraasiento, saldo };
      });

      const originalActualizado: MovimientoConContraasiento = {
        ...original,
        contraasiento: { id: resultado.contraasiento.id },
      };

      return {
        original: mapearMovimiento(originalActualizado),
        contraasiento: mapearMovimiento(resultado.contraasiento),
        saldo: formatearSaldo(resultado.saldo),
      };
    } catch (error) {
      if (esErrorUnico(error)) {
        throw new ConflictException({
          code: 'MOVEMENT_ALREADY_VOIDED',
          message: 'El movimiento ya fue anulado',
        });
      }
      throw error;
    }
  }

  private async asegurarClientaExiste(clienteId: string): Promise<void> {
    const clienta = await this.prisma.client.findUnique({
      where: { id: clienteId },
      select: { id: true },
    });
    if (!clienta) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Clienta no encontrada' });
    }
  }

  private validarImporte(valor: number): Prisma.Decimal {
    const importe = new Prisma.Decimal(valor);
    if (!importe.isFinite() || importe.lte(0) || importe.decimalPlaces() > 2) {
      throw new UnprocessableEntityException({
        code: 'INVALID_AMOUNT',
        message: 'El importe debe ser mayor a 0 y tener como máximo 2 decimales',
      });
    }
    return importe;
  }

  private validarReglasDeNegocio(dto: CrearMovimientoDto): void {
    if (dto.tipo === LedgerEntryType.PAGO && !dto.medioPago) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'El medio de pago es obligatorio para pagos',
      });
    }

    if (dto.tipo === LedgerEntryType.AJUSTE) {
      if (!dto.direccion) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'La dirección es obligatoria para ajustes',
        });
      }
      if (!dto.nota || dto.nota.trim().length === 0) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'La nota es obligatoria para ajustes',
        });
      }
    }

    if (dto.tipo !== LedgerEntryType.AJUSTE && dto.direccion !== undefined) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'La dirección solo aplica a ajustes',
      });
    }
  }

  private calcularImporteFirmado(
    tipo: LedgerEntryType,
    direccion: 'SUMA' | 'RESTA' | undefined,
    importe: Prisma.Decimal,
  ): Prisma.Decimal {
    if (tipo === LedgerEntryType.COMPRA) {
      return importe;
    }
    if (tipo === LedgerEntryType.PAGO) {
      return importe.neg();
    }
    return direccion === 'RESTA' ? importe.neg() : importe;
  }

  private async obtenerSaldoCliente(
    tx: Prisma.TransactionClient,
    clienteId: string,
  ): Promise<Prisma.Decimal> {
    const agregado = await tx.ledgerEntry.aggregate({
      where: { clienteId },
      _sum: { importe: true },
    });
    return agregado._sum.importe ?? new Prisma.Decimal(0);
  }
}
