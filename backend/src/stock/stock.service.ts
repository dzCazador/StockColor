import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CrearProductoDto } from './dto/crear-producto.dto.js';
import { ActualizarProductoDto } from './dto/actualizar-producto.dto.js';
import { ListarProductosDto } from './dto/listar-productos.dto.js';
import { CrearVarianteDto } from './dto/crear-variante.dto.js';
import { ActualizarVarianteDto } from './dto/actualizar-variante.dto.js';

type ProductoConVariantes = Prisma.ProductGetPayload<{
  include: { variantes: true };
}>;

type VariantePersistida = Prisma.ProductVariantGetPayload<Record<string, never>>;

function esErrorDeDuplicado(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function formatearDecimal(valor: Prisma.Decimal): string {
  return valor.toFixed(2);
}

function calcularFaltante(stockActual: Prisma.Decimal, stockDeseado: Prisma.Decimal): Prisma.Decimal {
  const faltante = stockDeseado.sub(stockActual);
  return faltante.gt(0) ? faltante : new Prisma.Decimal(0);
}

@Injectable()
export class StockService {
  constructor(private readonly prisma: PrismaService) {}

  async listarProductos(dto: ListarProductosDto) {
    const where = this.construirWhereProductos(dto);
    const ordenar = { nombre: 'asc' as const };

    if (dto.soloFaltante) {
      const productos = await this.prisma.product.findMany({
        where,
        orderBy: ordenar,
        include: { variantes: { orderBy: { creadoEn: 'asc' } } },
      });

      const filtrados = productos
        .map((producto) => {
          const variantesFaltantes = producto.variantes.filter((variante) =>
            this.tieneFaltante(variante),
          );
          return { ...producto, variantes: variantesFaltantes };
        })
        .filter((producto) => producto.variantes.length > 0);

      const total = filtrados.length;
      const data = filtrados
        .slice(dto.offset, dto.offset + dto.limit)
        .map((producto) => this.mapearProducto(producto));

      return { data, meta: { total, limit: dto.limit, offset: dto.offset } };
    }

    const [productos, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: ordenar,
        skip: dto.offset,
        take: dto.limit,
        include: { variantes: { orderBy: { creadoEn: 'asc' } } },
      }),
      this.prisma.product.count({ where }),
    ]);

    const data = productos.map((producto) => this.mapearProducto(producto));
    return { data, meta: { total, limit: dto.limit, offset: dto.offset } };
  }

  async crearProducto(dto: CrearProductoDto, usuarioId: string) {
    const nombre = dto.nombre.trim();
    if (nombre.length === 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'El nombre no puede estar vacío',
      });
    }

    const creada = await this.prisma.$transaction(async (tx) => {
      const producto = await tx.product.create({
        data: {
          nombre,
          marca: dto.marca ?? null,
          categoria: dto.categoria,
        },
        include: { variantes: true },
      });

      await tx.auditLog.create({
        data: {
          usuarioId,
          accion: AuditAction.CREAR,
          entidad: 'Product',
          entidadId: producto.id,
          detalle: { nombre: producto.nombre, categoria: producto.categoria },
        },
      });

      return producto;
    });

    return this.mapearProducto(creada);
  }

  async obtenerProductoPorId(id: string) {
    const producto = await this.prisma.product.findUnique({
      where: { id },
      include: { variantes: { orderBy: { creadoEn: 'asc' } } },
    });

    if (!producto) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Producto no encontrado' });
    }

    return this.mapearProducto(producto);
  }

  async actualizarProducto(id: string, dto: ActualizarProductoDto, usuarioId: string) {
    const existente = await this.prisma.product.findUnique({
      where: { id },
      include: { variantes: { orderBy: { creadoEn: 'asc' } } },
    });

    if (!existente) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Producto no encontrado' });
    }

    const data: Prisma.ProductUpdateInput = {};
    const campos: string[] = [];

    if (dto.nombre !== undefined) {
      const nombre = dto.nombre.trim();
      if (nombre.length === 0) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'El nombre no puede estar vacío',
        });
      }
      if (nombre !== existente.nombre) {
        data.nombre = nombre;
        campos.push('nombre');
      }
    }

    if (dto.marca !== undefined) {
      const marca = dto.marca ?? null;
      if (marca !== existente.marca) {
        data.marca = marca;
        campos.push('marca');
      }
    }

    if (dto.categoria !== undefined && dto.categoria !== existente.categoria) {
      data.categoria = dto.categoria;
      campos.push('categoria');
    }

    if (dto.activo !== undefined && dto.activo !== existente.activo) {
      data.activo = dto.activo;
      campos.push('activo');
    }

    if (campos.length === 0) {
      return this.mapearProducto(existente);
    }

    const actualizado = await this.prisma.$transaction(async (tx) => {
      const producto = await tx.product.update({
        where: { id },
        data,
        include: { variantes: { orderBy: { creadoEn: 'asc' } } },
      });

      await tx.auditLog.create({
        data: {
          usuarioId,
          accion: AuditAction.MODIFICAR,
          entidad: 'Product',
          entidadId: producto.id,
          detalle: { campos },
        },
      });

      return producto;
    });

    return this.mapearProducto(actualizado);
  }

  async crearVariante(productoId: string, dto: CrearVarianteDto, usuarioId: string) {
    const producto = await this.prisma.product.findUnique({
      where: { id: productoId },
      select: { id: true },
    });

    if (!producto) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Producto no encontrado' });
    }

    const color = this.normalizarTextoOpcional(dto.color);
    const volumen = dto.volumen ?? null;
    const sku = this.normalizarTextoOpcional(dto.sku);

    if (color !== null && volumen !== null) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Una variante no puede tener color y volumen a la vez',
      });
    }

    const stockDeseado = this.validarStockDeseado(dto.stockDeseado);

    try {
      const creada = await this.prisma.$transaction(async (tx) => {
        const variante = await tx.productVariant.create({
          data: {
            productoId,
            color,
            volumen,
            sku,
            stockDeseado,
            stockActual: new Prisma.Decimal(0),
          },
        });

        await tx.auditLog.create({
          data: {
            usuarioId,
            accion: AuditAction.CREAR,
            entidad: 'ProductVariant',
            entidadId: variante.id,
            detalle: { productoId, color, volumen },
          },
        });

        return variante;
      });

      return this.mapearVariante(creada);
    } catch (error) {
      if (esErrorDeDuplicado(error)) {
        throw new ConflictException({
          code: 'DUPLICATE_VARIANT',
          message: 'Ya existe una variante con ese color/volumen para este producto',
        });
      }
      throw error;
    }
  }

  async actualizarVariante(id: string, dto: ActualizarVarianteDto, usuarioId: string) {
    const existente = await this.prisma.productVariant.findUnique({ where: { id } });

    if (!existente) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Variante no encontrada' });
    }

    const data: Prisma.ProductVariantUpdateInput = {};
    const campos: string[] = [];

    if (dto.stockDeseado !== undefined) {
      const stockDeseado = this.validarStockDeseado(dto.stockDeseado);
      if (!stockDeseado.equals(existente.stockDeseado)) {
        data.stockDeseado = stockDeseado;
        campos.push('stockDeseado');
      }
    }

    if (dto.activo !== undefined && dto.activo !== existente.activo) {
      data.activo = dto.activo;
      campos.push('activo');
    }

    if (dto.sku !== undefined) {
      const sku = this.normalizarTextoOpcional(dto.sku);
      if (sku !== existente.sku) {
        data.sku = sku;
        campos.push('sku');
      }
    }

    if (campos.length === 0) {
      return this.mapearVariante(existente);
    }

    const actualizada = await this.prisma.$transaction(async (tx) => {
      const variante = await tx.productVariant.update({ where: { id }, data });

      await tx.auditLog.create({
        data: {
          usuarioId,
          accion: AuditAction.MODIFICAR,
          entidad: 'ProductVariant',
          entidadId: variante.id,
          detalle: { campos },
        },
      });

      return variante;
    });

    return this.mapearVariante(actualizada);
  }

  private construirWhereProductos(dto: ListarProductosDto): Prisma.ProductWhereInput {
    const where: Prisma.ProductWhereInput = {};

    if (dto.activo !== undefined) {
      where.activo = dto.activo;
    }

    if (dto.categoria !== undefined) {
      where.categoria = dto.categoria;
    }

    if (dto.q) {
      const q = dto.q.trim();
      if (q.length > 0) {
        where.OR = [
          { nombre: { contains: q, mode: 'insensitive' } },
          { marca: { contains: q, mode: 'insensitive' } },
          { variantes: { some: { color: { contains: q, mode: 'insensitive' } } } },
        ];
      }
    }

    return where;
  }

  private tieneFaltante(variante: VariantePersistida): boolean {
    return variante.stockDeseado.gt(variante.stockActual);
  }

  private normalizarTextoOpcional(valor: string | undefined): string | null {
    if (valor === undefined) return null;
    const recortado = valor.trim();
    return recortado.length === 0 ? null : recortado;
  }

  private validarStockDeseado(valor: number | undefined): Prisma.Decimal {
    if (valor === undefined) {
      return new Prisma.Decimal(0);
    }

    const decimal = new Prisma.Decimal(valor);
    if (!decimal.isFinite() || decimal.lt(0) || decimal.decimalPlaces() > 2) {
      throw new UnprocessableEntityException({
        code: 'INVALID_AMOUNT',
        message: 'El stock deseado debe ser mayor o igual a 0 y tener como máximo 2 decimales',
      });
    }

    return decimal;
  }

  private mapearProducto(producto: ProductoConVariantes) {
    return {
      id: producto.id,
      nombre: producto.nombre,
      marca: producto.marca,
      categoria: producto.categoria,
      activo: producto.activo,
      creadoEn: producto.creadoEn,
      actualizadoEn: producto.actualizadoEn,
      variantes: producto.variantes.map((variante) => this.mapearVariante(variante)),
    };
  }

  private mapearVariante(variante: VariantePersistida) {
    const faltante = calcularFaltante(variante.stockActual, variante.stockDeseado);

    return {
      id: variante.id,
      productoId: variante.productoId,
      sku: variante.sku,
      color: variante.color,
      volumen: variante.volumen,
      stockActual: formatearDecimal(variante.stockActual),
      stockDeseado: formatearDecimal(variante.stockDeseado),
      faltante: formatearDecimal(faltante),
      activo: variante.activo,
    };
  }
}
