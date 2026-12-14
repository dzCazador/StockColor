import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizarTexto } from '../common/normalizacion.js';
import { hoyOperacion } from '../common/fechas.js';
import { CrearClientaDto } from './dto/crear-clienta.dto.js';
import { ActualizarClientaDto } from './dto/actualizar-clienta.dto.js';
import { ListarClientasDto } from './dto/listar-clientas.dto.js';

type ResumenLedger = {
  saldo: Prisma.Decimal;
  ultimoPagoAt: Date | null;
  ultimaCompraAt: Date | null;
};

type ClientaBase = {
  id: string;
  nombre: string;
  alias: string | null;
  telefono: string | null;
  activo: boolean;
};

type ClientaPersistida = ClientaBase & {
  creadoEn: Date;
  actualizadoEn: Date;
};

function inicioDeDiaUtc(fecha: Date): Date {
  return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
}

function diasDesde(fecha: Date): number {
  const hoy = hoyOperacion();
  const objetivo = inicioDeDiaUtc(fecha);
  const diffMs = hoy.getTime() - objetivo.getTime();
  return Math.max(0, Math.floor(diffMs / 86_400_000));
}

function formatearFecha(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function formatearSaldo(valor: Prisma.Decimal): string {
  return valor.toFixed(2);
}

function esErrorDeDuplicado(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

@Injectable()
export class ClientasService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(dto: ListarClientasDto) {
    const where = this.construirWhere(dto);
    const ordenar = { nombre: 'asc' as const };

    if (dto.conSaldo) {
      const clientas = await this.prisma.client.findMany({ where, orderBy: ordenar });
      const resumenes = await this.obtenerResumenes(clientas.map((clienta) => clienta.id));
      const filtradas = clientas
        .map((clienta) => {
          const resumen = resumenes.get(clienta.id);
          const saldo = resumen?.saldo ?? new Prisma.Decimal(0);
          return { clienta, resumen, saldo };
        })
        .filter((item) => !item.saldo.equals(0))
        .map((item) => this.mapearClientaListado(item.clienta, item.resumen));

      const total = filtradas.length;
      const data = filtradas.slice(dto.offset, dto.offset + dto.limit);
      return { data, meta: { total, limit: dto.limit, offset: dto.offset } };
    }

    const [clientas, total] = await this.prisma.$transaction([
      this.prisma.client.findMany({
        where,
        orderBy: ordenar,
        skip: dto.offset,
        take: dto.limit,
      }),
      this.prisma.client.count({ where }),
    ]);

    const resumenes = await this.obtenerResumenes(clientas.map((clienta) => clienta.id));
    const data = clientas.map((clienta) => this.mapearClientaListado(clienta, resumenes.get(clienta.id)));
    return { data, meta: { total, limit: dto.limit, offset: dto.offset } };
  }

  async crear(dto: CrearClientaDto, usuarioId: string) {
    const nombre = dto.nombre.trim();
    const nombreNormalizado = normalizarTexto(nombre);
    if (nombreNormalizado.length === 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'El nombre no puede estar vacío',
      });
    }

    const existente = await this.prisma.client.findUnique({
      where: { nombreNormalizado },
      select: { id: true },
    });
    if (existente) {
      throw new ConflictException({
        code: 'DUPLICATE_CLIENT',
        message: 'Ya existe una clienta con ese nombre',
      });
    }

    try {
      const creada = await this.prisma.$transaction(async (tx) => {
        const clienta = await tx.client.create({
          data: {
            nombre,
            nombreNormalizado,
            alias: dto.alias ?? null,
            telefono: dto.telefono ?? null,
          },
        });

        await tx.auditLog.create({
          data: {
            usuarioId,
            accion: AuditAction.CREAR,
            entidad: 'Client',
            entidadId: clienta.id,
            detalle: { nombre: clienta.nombre },
          },
        });

        return clienta;
      });

      return this.mapearClienta(creada);
    } catch (error) {
      if (esErrorDeDuplicado(error)) {
        throw new ConflictException({
          code: 'DUPLICATE_CLIENT',
          message: 'Ya existe una clienta con ese nombre',
        });
      }
      throw error;
    }
  }

  async obtenerPorId(id: string) {
    const clienta = await this.prisma.client.findUnique({ where: { id } });
    if (!clienta) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Clienta no encontrada' });
    }

    const resumenes = await this.obtenerResumenes([clienta.id]);
    const resumen = resumenes.get(clienta.id);
    const saldo = resumen?.saldo ?? new Prisma.Decimal(0);

    return {
      id: clienta.id,
      nombre: clienta.nombre,
      alias: clienta.alias,
      telefono: clienta.telefono,
      activo: clienta.activo,
      saldo: formatearSaldo(saldo),
      ...this.calcularPago(resumen, saldo),
      creadoEn: clienta.creadoEn,
      actualizadoEn: clienta.actualizadoEn,
    };
  }

  async actualizar(id: string, dto: ActualizarClientaDto, usuarioId: string) {
    const existente = await this.prisma.client.findUnique({ where: { id } });
    if (!existente) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Clienta no encontrada' });
    }

    const data: Prisma.ClientUpdateInput = {};
    const campos: string[] = [];

    if (dto.nombre !== undefined) {
      const nombre = dto.nombre.trim();
      const nombreNormalizado = normalizarTexto(nombre);
      if (nombreNormalizado.length === 0) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'El nombre no puede estar vacío',
        });
      }

      if (nombreNormalizado !== existente.nombreNormalizado) {
        const duplicado = await this.prisma.client.findUnique({
          where: { nombreNormalizado },
          select: { id: true },
        });
        if (duplicado && duplicado.id !== id) {
          throw new ConflictException({
            code: 'DUPLICATE_CLIENT',
            message: 'Ya existe una clienta con ese nombre',
          });
        }
        data.nombreNormalizado = nombreNormalizado;
      }

      if (nombre !== existente.nombre) {
        data.nombre = nombre;
      }

      if (nombre !== existente.nombre || nombreNormalizado !== existente.nombreNormalizado) {
        campos.push('nombre');
      }
    }

    if (dto.alias !== undefined && dto.alias !== existente.alias) {
      data.alias = dto.alias;
      campos.push('alias');
    }

    if (dto.telefono !== undefined && dto.telefono !== existente.telefono) {
      data.telefono = dto.telefono;
      campos.push('telefono');
    }

    if (dto.activo !== undefined && dto.activo !== existente.activo) {
      data.activo = dto.activo;
      campos.push('activo');
    }

    if (campos.length === 0) {
      return this.mapearClienta(existente);
    }

    try {
      const actualizada = await this.prisma.$transaction(async (tx) => {
        const clienta = await tx.client.update({ where: { id }, data });
        await tx.auditLog.create({
          data: {
            usuarioId,
            accion: AuditAction.MODIFICAR,
            entidad: 'Client',
            entidadId: clienta.id,
            detalle: { campos },
          },
        });
        return clienta;
      });

      return this.mapearClienta(actualizada);
    } catch (error) {
      if (esErrorDeDuplicado(error)) {
        throw new ConflictException({
          code: 'DUPLICATE_CLIENT',
          message: 'Ya existe una clienta con ese nombre',
        });
      }
      throw error;
    }
  }

  private construirWhere(dto: ListarClientasDto): Prisma.ClientWhereInput {
    const where: Prisma.ClientWhereInput = {};

    if (dto.activo !== undefined) {
      where.activo = dto.activo;
    }

    if (dto.q) {
      const qNormalizada = normalizarTexto(dto.q);
      if (qNormalizada.length > 0) {
        where.OR = [
          { nombreNormalizado: { contains: qNormalizada } },
          { alias: { contains: dto.q.trim(), mode: 'insensitive' } },
        ];
      }
    }

    return where;
  }

  private async obtenerResumenes(clienteIds: string[]): Promise<Map<string, ResumenLedger>> {
    const resumenes = new Map<string, ResumenLedger>();
    if (clienteIds.length === 0) {
      return resumenes;
    }

    const [grupos, pagos, compras] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({
        by: ['clienteId'],
        where: { clienteId: { in: clienteIds } },
        _sum: { importe: true },
      }),
      this.prisma.ledgerEntry.groupBy({
        by: ['clienteId'],
        where: {
          clienteId: { in: clienteIds },
          tipo: 'PAGO',
          contraasiento: { is: null },
        },
        _max: { fecha: true },
      }),
      this.prisma.ledgerEntry.groupBy({
        by: ['clienteId'],
        where: {
          clienteId: { in: clienteIds },
          tipo: 'COMPRA',
          contraasiento: { is: null },
        },
        _max: { fecha: true },
      }),
    ]);

    const ultimosPagos = new Map<string, Date | null>();
    for (const pago of pagos) {
      ultimosPagos.set(pago.clienteId, pago._max.fecha ?? null);
    }

    const ultimasCompras = new Map<string, Date | null>();
    for (const compra of compras) {
      ultimasCompras.set(compra.clienteId, compra._max.fecha ?? null);
    }

    for (const grupo of grupos) {
      resumenes.set(grupo.clienteId, {
        saldo: grupo._sum.importe ?? new Prisma.Decimal(0),
        ultimoPagoAt: ultimosPagos.get(grupo.clienteId) ?? null,
        ultimaCompraAt: ultimasCompras.get(grupo.clienteId) ?? null,
      });
    }

    return resumenes;
  }

  private calcularPago(resumen: ResumenLedger | undefined, saldo: Prisma.Decimal) {
    const ultimoPagoAt = resumen?.ultimoPagoAt ?? null;
    const ultimaCompraAt = resumen?.ultimaCompraAt ?? null;
    const diasSinPago = ultimoPagoAt ? diasDesde(ultimoPagoAt) : null;
    const diasDesdeUltimaCompra = ultimaCompraAt ? diasDesde(ultimaCompraAt) : null;
    // Con pagos se mide desde el último pago; sin pagos, desde la última compra.
    const diasReferencia = diasSinPago ?? diasDesdeUltimaCompra;

    return {
      ultimoPagoAt: ultimoPagoAt ? formatearFecha(ultimoPagoAt) : null,
      ultimaCompraAt: ultimaCompraAt ? formatearFecha(ultimaCompraAt) : null,
      diasSinPago,
      diasDesdeUltimaCompra,
      pagoVencido: saldo.gt(0) && diasReferencia !== null && diasReferencia > 30,
    };
  }

  private mapearClientaListado(clienta: ClientaBase, resumen: ResumenLedger | undefined) {
    const saldo = resumen?.saldo ?? new Prisma.Decimal(0);

    return {
      id: clienta.id,
      nombre: clienta.nombre,
      alias: clienta.alias,
      telefono: clienta.telefono,
      activo: clienta.activo,
      saldo: formatearSaldo(saldo),
      ...this.calcularPago(resumen, saldo),
    };
  }

  private mapearClienta(clienta: ClientaPersistida) {
    return {
      id: clienta.id,
      nombre: clienta.nombre,
      alias: clienta.alias,
      telefono: clienta.telefono,
      activo: clienta.activo,
      creadoEn: clienta.creadoEn,
      actualizadoEn: clienta.actualizadoEn,
    };
  }
}
