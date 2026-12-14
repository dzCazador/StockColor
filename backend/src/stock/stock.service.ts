import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditAction, Prisma, StockMovementReason, StockMovementType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CrearProductoDto } from './dto/crear-producto.dto.js';
import { ActualizarProductoDto } from './dto/actualizar-producto.dto.js';
import { ListarProductosDto } from './dto/listar-productos.dto.js';
import { CrearVarianteDto } from './dto/crear-variante.dto.js';
import { ActualizarVarianteDto } from './dto/actualizar-variante.dto.js';
import { CrearMovimientoStockDto } from './dto/crear-movimiento-stock.dto.js';
import { ListarMovimientosStockDto } from './dto/listar-movimientos-stock.dto.js';
import { ListarMovimientosVarianteDto } from './dto/listar-movimientos-variante.dto.js';
import { ListarReposicionDto } from './dto/listar-reposicion.dto.js';
import { ExportarReposicionDto } from './dto/exportar-reposicion.dto.js';

type ProductoConVariantes = Prisma.ProductGetPayload<{
  include: { variantes: true };
}>;

type VariantePersistida = Prisma.ProductVariantGetPayload<Record<string, never>>;

type VarianteConProducto = Prisma.ProductVariantGetPayload<{
  include: { producto: { select: { id: true; nombre: true; marca: true } } };
}>;

type MovimientoConVariante = Prisma.StockMovementGetPayload<{
  include: {
    variante: {
      select: {
        id: true;
        color: true;
        volumen: true;
        producto: { select: { id: true; nombre: true; marca: true } };
      };
    };
  };
}>;

type VarianteParaReposicion = Prisma.ProductVariantGetPayload<{
  include: { producto: { select: { id: true; nombre: true; marca: true; categoria: true; activo: true } } };
}>;

type ItemReposicion = {
  varianteId: string;
  productoId: string;
  producto: string;
  marca: string | null;
  categoria: string;
  color: string | null;
  volumen: number | null;
  sku: string | null;
  stockActual: number;
  stockDeseado: number;
  faltante: number;
};

function esErrorDeDuplicado(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

function calcularFaltante(stockActual: number, stockDeseado: number): number {
  return Math.max(0, stockDeseado - stockActual);
}

function formatearPrecio(valor: Prisma.Decimal): string {
  return valor.toFixed(2);
}

type ClaveOrdenVariante = {
  grupo: number;
  reflejoNum: number;
  reflejoText: string;
  base: number;
  volumen: number;
  sku: string;
  color: string;
};

function claveOrdenVariante(v: { color: string | null; volumen: number | null; sku: string | null }): ClaveOrdenVariante {
  const color = (v.color ?? '').trim();
  const volumen = v.volumen ?? Number.POSITIVE_INFINITY;
  const sku = (v.sku ?? '').trim().toLowerCase();
  const m = color.match(/^(\d+)(?:\.(.+))?$/);
  if (!m) {
    const n = color.match(/^(\d+)/);
    return {
      grupo: 2,
      reflejoNum: Number.POSITIVE_INFINITY,
      reflejoText: color.toLowerCase(),
      base: n ? Number(n[1]) : Number.POSITIVE_INFINITY,
      volumen,
      sku,
      color: color.toLowerCase(),
    };
  }
  const base = Number(m[1]);
  const reflejo = m[2];
  if (reflejo === undefined) {
    return { grupo: 0, reflejoNum: -1, reflejoText: '', base, volumen, sku, color: color.toLowerCase() };
  }
  const soloNumero = /^\d+$/.test(reflejo);
  return {
    grupo: 1,
    reflejoNum: soloNumero ? Number(reflejo) : Number.POSITIVE_INFINITY,
    reflejoText: reflejo.toLowerCase(),
    base,
    volumen,
    sku,
    color: color.toLowerCase(),
  };
}

function compararVariantes(
  a: { color: string | null; volumen: number | null; sku: string | null },
  b: { color: string | null; volumen: number | null; sku: string | null },
): number {
  const ka = claveOrdenVariante(a);
  const kb = claveOrdenVariante(b);
  return (
    ka.grupo - kb.grupo ||
    ka.reflejoNum - kb.reflejoNum ||
    ka.reflejoText.localeCompare(kb.reflejoText, 'es') ||
    ka.base - kb.base ||
    ka.volumen - kb.volumen ||
    ka.sku.localeCompare(kb.sku, 'es') ||
    ka.color.localeCompare(kb.color, 'es')
  );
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

function inicioDeDiaUtc(fecha: Date): Date {
  return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
}

function inicioDeDiaSiguienteUtc(fecha: Date): Date {
  return new Date(
    Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate() + 1),
  );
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
        include: { variantes: { orderBy: [{ color: 'asc' }, { volumen: 'asc' }, { sku: 'asc' }] } },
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
        include: { variantes: { orderBy: [{ color: 'asc' }, { volumen: 'asc' }, { sku: 'asc' }] } },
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

    const precio = this.validarPrecioRequerido(dto.precio);

    const creada = await this.prisma.$transaction(async (tx) => {
      const producto = await tx.product.create({
        data: {
          nombre,
          marca: dto.marca ?? null,
          precio,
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
          detalle: {
            nombre: producto.nombre,
            categoria: producto.categoria,
            precio: formatearPrecio(producto.precio),
          },
        },
      });

      return producto;
    });

    return this.mapearProducto(creada);
  }

  async obtenerProductoPorId(id: string) {
    const producto = await this.prisma.product.findUnique({
      where: { id },
      include: { variantes: { orderBy: [{ color: 'asc' }, { volumen: 'asc' }, { sku: 'asc' }] } },
    });

    if (!producto) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Producto no encontrado' });
    }

    return this.mapearProducto(producto);
  }

  async actualizarProducto(id: string, dto: ActualizarProductoDto, usuarioId: string) {
    const existente = await this.prisma.product.findUnique({
      where: { id },
      include: { variantes: { orderBy: [{ color: 'asc' }, { volumen: 'asc' }, { sku: 'asc' }] } },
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

    if (dto.precio !== undefined) {
      const precio = this.validarPrecio(dto.precio);
      if (!precio.equals(existente.precio)) {
        data.precio = precio;
        campos.push('precio');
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
        include: { variantes: { orderBy: [{ color: 'asc' }, { volumen: 'asc' }, { sku: 'asc' }] } },
      });

      await tx.auditLog.create({
        data: {
          usuarioId,
          accion: AuditAction.MODIFICAR,
          entidad: 'Product',
          entidadId: producto.id,
          detalle: { campos, precio: formatearPrecio(producto.precio) },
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
            stockActual: 0,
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

    if (dto.stockActual !== undefined) {
      const stockActual = this.validarStockActual(dto.stockActual);
      if (stockActual !== existente.stockActual) {
        data.stockActual = stockActual;
        campos.push('stockActual');
      }
    }

    if (dto.stockDeseado !== undefined) {
      const stockDeseado = this.validarStockDeseado(dto.stockDeseado);
      if (stockDeseado !== existente.stockDeseado) {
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

  async obtenerVariantePorId(id: string) {
    const variante = await this.prisma.productVariant.findUnique({
      where: { id },
      include: { producto: { select: { id: true, nombre: true, marca: true } } },
    });

    if (!variante) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Variante no encontrada' });
    }

    return this.mapearVarianteConProducto(variante);
  }

  async crearMovimientoStock(dto: CrearMovimientoStockDto, usuarioId: string) {
    const cantidad = this.validarCantidadMovimiento(dto.cantidad);
    this.validarReglasMovimiento(dto);

    const resultado = await this.prisma.$transaction(async (tx) => {
      const variante = await tx.productVariant.findUnique({
        where: { id: dto.varianteId },
        include: { producto: { select: { id: true, nombre: true, marca: true } } },
      });

      if (!variante) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'Variante no encontrada' });
      }

      if (dto.comprobanteId) {
        const comprobante = await tx.receipt.findUnique({
          where: { id: dto.comprobanteId },
          select: { id: true },
        });
        if (!comprobante) {
          throw new NotFoundException({ code: 'NOT_FOUND', message: 'Comprobante no encontrado' });
        }
      }

      const cantidadFirmada = this.calcularCantidadFirmada(dto.tipo, dto.direccion, cantidad);
      const nuevoStock = variante.stockActual + cantidadFirmada;

      // Stock negativo permitido (decisión #20 actualizada).

      const movimiento = await tx.stockMovement.create({
        data: {
          varianteId: dto.varianteId,
          tipo: dto.tipo,
          cantidad: cantidadFirmada,
          motivo: dto.motivo,
          comprobanteId: dto.comprobanteId ?? null,
          nota: dto.nota?.trim() || null,
          creadoPorId: usuarioId,
        },
      });

      const varianteActualizada = await tx.productVariant.update({
        where: { id: dto.varianteId },
        data: { stockActual: nuevoStock },
        include: { producto: { select: { id: true, nombre: true, marca: true } } },
      });

      await tx.auditLog.create({
        data: {
          usuarioId,
          accion: AuditAction.CREAR,
          entidad: 'StockMovement',
          entidadId: movimiento.id,
          detalle: {
            varianteId: dto.varianteId,
            tipo: dto.tipo,
            motivo: dto.motivo,
          },
        },
      });

      return { movimiento, variante: varianteActualizada };
    });

    return {
      movimiento: this.mapearMovimiento(resultado.movimiento),
      variante: this.mapearVarianteConProducto(resultado.variante),
    };
  }

  async listarMovimientosStock(dto: ListarMovimientosStockDto) {
    if (dto.varianteId) {
      await this.asegurarVarianteExiste(dto.varianteId);
    }

    const where: Prisma.StockMovementWhereInput = {};
    if (dto.varianteId) where.varianteId = dto.varianteId;
    if (dto.tipo) where.tipo = dto.tipo;
    if (dto.motivo) where.motivo = dto.motivo;

    const rangoFecha = this.construirRangoCreadoEn(dto.desde, dto.hasta);
    if (rangoFecha) where.creadoEn = rangoFecha;

    const [movimientos, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        orderBy: { creadoEn: 'desc' },
        skip: dto.offset,
        take: dto.limit,
        include: {
          variante: {
            select: {
              id: true,
              color: true,
              volumen: true,
              producto: { select: { id: true, nombre: true, marca: true } },
            },
          },
        },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return {
      data: movimientos.map((movimiento) => this.mapearMovimientoConVariante(movimiento)),
      meta: { total, limit: dto.limit, offset: dto.offset },
    };
  }

  async listarMovimientosPorVariante(varianteId: string, dto: ListarMovimientosVarianteDto) {
    await this.asegurarVarianteExiste(varianteId);

    const where: Prisma.StockMovementWhereInput = { varianteId };
    const [movimientos, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        orderBy: { creadoEn: 'desc' },
        skip: dto.offset,
        take: dto.limit,
        include: {
          variante: {
            select: {
              id: true,
              color: true,
              volumen: true,
              producto: { select: { id: true, nombre: true, marca: true } },
            },
          },
        },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);

    return {
      data: movimientos.map((movimiento) => this.mapearMovimientoConVariante(movimiento)),
      meta: { total, limit: dto.limit, offset: dto.offset },
    };
  }

  async listarReposicion(dto: ListarReposicionDto) {
    const items = await this.obtenerItemsReposicion(dto);
    const total = items.length;
    const data = items.slice(dto.offset, dto.offset + dto.limit);
    return { data, meta: { total, limit: dto.limit, offset: dto.offset } };
  }

  async exportarReposicionCsv(dto: ExportarReposicionDto): Promise<string> {
    const items = await this.obtenerItemsReposicion(dto);
    const header = 'marca,categoria,producto,variante,stock_actual,stock_deseado,faltante';
    const rows = items.map((item) => this.formatearFilaReposicionCsv(item));
    // BOM UTF-8 para que Excel abra correctamente acentos en archivos CSV.
    return '\uFEFF' + [header, ...rows].join('\n');
  }

  private async obtenerItemsReposicion(dto: {
    marca?: string;
    categoria?: ListarReposicionDto['categoria'];
  }): Promise<ItemReposicion[]> {
    const whereProducto: Prisma.ProductWhereInput = { activo: true };
    if (dto.categoria !== undefined) {
      whereProducto.categoria = dto.categoria;
    }
    if (dto.marca && dto.marca.trim().length > 0) {
      whereProducto.marca = { contains: dto.marca.trim(), mode: 'insensitive' };
    }

    // El faltante compara dos columnas (stockDeseado vs stockActual), condición no soportada
    // por el where de Prisma. Se cargan variantes candidatas (producto/variante activos, con
    // filtros de marca/categoría) y se filtra/pagina en memoria, mismo criterio que soloFaltante.
    const variantes = await this.prisma.productVariant.findMany({
      where: {
        activo: true,
        producto: whereProducto,
      },
      include: {
        producto: { select: { id: true, nombre: true, marca: true, categoria: true, activo: true } },
      },
    });

    return variantes
      .filter((variante) => this.tieneFaltante(variante))
      .sort((a, b) => this.compararReposicion(a, b))
      .map((variante) => this.mapearItemReposicion(variante));
  }

  private compararReposicion(a: VarianteParaReposicion, b: VarianteParaReposicion): number {
    return (
      this.compararTextoOpcional(a.producto.marca, b.producto.marca) ||
      a.producto.nombre.localeCompare(b.producto.nombre, 'es', { sensitivity: 'base' }) ||
      this.compararTextoOpcional(a.color, b.color) ||
      this.compararNumeroOpcional(a.volumen, b.volumen)
    );
  }

  private compararTextoOpcional(a: string | null, b: string | null): number {
    // nulls al final para color/volumen (y también para marca, orden estable y predecible).
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return a.localeCompare(b, 'es', { sensitivity: 'base' });
  }

  private compararNumeroOpcional(a: number | null, b: number | null): number {
    // nulls al final, consistente con color/volumen.
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return a - b;
  }

  private mapearItemReposicion(variante: VarianteParaReposicion): ItemReposicion {
    const faltante = calcularFaltante(variante.stockActual, variante.stockDeseado);
    return {
      varianteId: variante.id,
      productoId: variante.productoId,
      producto: variante.producto.nombre,
      marca: variante.producto.marca,
      categoria: variante.producto.categoria,
      color: variante.color,
      volumen: variante.volumen,
      sku: variante.sku,
      stockActual: variante.stockActual,
      stockDeseado: variante.stockDeseado,
      faltante,
    };
  }

  private formatearFilaReposicionCsv(item: ItemReposicion): string {
    return [
      item.marca ?? '',
      item.categoria,
      item.producto,
      this.formatearVarianteReposicion(item.color, item.volumen),
      String(item.stockActual),
      String(item.stockDeseado),
      String(item.faltante),
    ]
      .map((valor) => this.escaparCsv(valor))
      .join(',');
  }

  private formatearVarianteReposicion(color: string | null, volumen: number | null): string {
    if (color && volumen !== null) return `${color} ${volumen} vol`;
    if (color) return color;
    if (volumen !== null) return `${volumen} vol`;
    return 'único';
  }

  private escaparCsv(valor: string): string {
    if (/[",\n\r]/.test(valor)) {
      return `"${valor.replace(/"/g, '""')}"`;
    }
    return valor;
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
    return variante.stockDeseado > variante.stockActual;
  }

  private normalizarTextoOpcional(valor: string | null | undefined): string | null {
    if (valor === null || valor === undefined) return null;
    const recortado = valor.trim();
    return recortado.length === 0 ? null : recortado;
  }

  private validarPrecioRequerido(valor: number | null | undefined): Prisma.Decimal {
    if (valor === undefined || valor === null) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'El precio es obligatorio',
      });
    }

    return this.validarPrecio(valor);
  }

  private validarPrecio(valor: number | null): Prisma.Decimal {
    const precio = new Prisma.Decimal(valor ?? Number.NaN);
    if (!precio.isFinite() || precio.lt(0) || precio.decimalPlaces() > 2) {
      throw new UnprocessableEntityException({
        code: 'INVALID_AMOUNT',
        message: 'El precio debe ser mayor o igual a 0 y tener como máximo 2 decimales',
      });
    }
    return precio;
  }

  private validarStockActual(valor: number): number {
    if (!Number.isInteger(valor)) {
      throw new UnprocessableEntityException({
        code: 'INVALID_AMOUNT',
        message: 'El stock actual debe ser un número entero',
      });
    }
    return valor;
  }

  private validarStockDeseado(valor: number | undefined): number {
    if (valor === undefined) {
      return 0;
    }

    if (!Number.isInteger(valor) || valor < 0) {
      throw new UnprocessableEntityException({
        code: 'INVALID_AMOUNT',
        message: 'El stock deseado debe ser un número entero mayor o igual a 0',
      });
    }

    return valor;
  }

  private mapearProducto(producto: ProductoConVariantes) {
    return {
      id: producto.id,
      nombre: producto.nombre,
      marca: producto.marca,
      precio: formatearPrecio(producto.precio),
      categoria: producto.categoria,
      activo: producto.activo,
      creadoEn: producto.creadoEn,
      actualizadoEn: producto.actualizadoEn,
      variantes: [...producto.variantes]
        .sort(compararVariantes)
        .map((variante) => this.mapearVariante(variante)),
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
      stockActual: variante.stockActual,
      stockDeseado: variante.stockDeseado,
      faltante,
      activo: variante.activo,
    };
  }

  private mapearVarianteConProducto(variante: VarianteConProducto) {
    const faltante = calcularFaltante(variante.stockActual, variante.stockDeseado);

    return {
      id: variante.id,
      productoId: variante.productoId,
      sku: variante.sku,
      color: variante.color,
      volumen: variante.volumen,
      stockActual: variante.stockActual,
      stockDeseado: variante.stockDeseado,
      faltante,
      activo: variante.activo,
      producto: {
        id: variante.producto.id,
        nombre: variante.producto.nombre,
        marca: variante.producto.marca,
      },
    };
  }

  private mapearMovimiento(movimiento: {
    id: string;
    varianteId: string;
    tipo: StockMovementType;
    cantidad: number;
    motivo: StockMovementReason;
    comprobanteId: string | null;
    nota: string | null;
    creadoPorId: string | null;
    creadoEn: Date;
  }) {
    return {
      id: movimiento.id,
      varianteId: movimiento.varianteId,
      tipo: movimiento.tipo,
      cantidad: movimiento.cantidad,
      motivo: movimiento.motivo,
      comprobanteId: movimiento.comprobanteId,
      nota: movimiento.nota,
      creadoPorId: movimiento.creadoPorId,
      creadoEn: movimiento.creadoEn,
    };
  }

  private mapearMovimientoConVariante(movimiento: MovimientoConVariante) {
    return {
      id: movimiento.id,
      varianteId: movimiento.varianteId,
      tipo: movimiento.tipo,
      cantidad: movimiento.cantidad,
      motivo: movimiento.motivo,
      comprobanteId: movimiento.comprobanteId,
      nota: movimiento.nota,
      creadoPorId: movimiento.creadoPorId,
      creadoEn: movimiento.creadoEn,
      variante: {
        id: movimiento.variante.id,
        color: movimiento.variante.color,
        volumen: movimiento.variante.volumen,
        producto: {
          id: movimiento.variante.producto.id,
          nombre: movimiento.variante.producto.nombre,
          marca: movimiento.variante.producto.marca,
        },
      },
    };
  }

  private async asegurarVarianteExiste(varianteId: string): Promise<void> {
    const variante = await this.prisma.productVariant.findUnique({
      where: { id: varianteId },
      select: { id: true },
    });

    if (!variante) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Variante no encontrada' });
    }
  }

  private validarCantidadMovimiento(valor: number): number {
    if (!Number.isInteger(valor) || valor <= 0) {
      throw new UnprocessableEntityException({
        code: 'INVALID_AMOUNT',
        message: 'La cantidad debe ser un número entero mayor a 0',
      });
    }
    return valor;
  }

  private validarReglasMovimiento(dto: CrearMovimientoStockDto): void {
    if (dto.tipo === StockMovementType.AJUSTE) {
      if (!dto.direccion) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'La dirección es obligatoria para ajustes',
        });
      }
      return;
    }

    // ENTRADA/SALIDA: se rechaza direccion para evitar ambigüedad (el signo lo define el tipo).
    if (dto.direccion !== undefined) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'La dirección solo aplica a ajustes',
      });
    }
  }

  private calcularCantidadFirmada(
    tipo: StockMovementType,
    direccion: 'SUMA' | 'RESTA' | undefined,
    cantidad: number,
  ): number {
    if (tipo === StockMovementType.ENTRADA) {
      return cantidad;
    }
    if (tipo === StockMovementType.SALIDA) {
      return -cantidad;
    }
    return direccion === 'RESTA' ? -cantidad : cantidad;
  }

  private construirRangoCreadoEn(
    desde: string | undefined,
    hasta: string | undefined,
  ): Prisma.DateTimeFilter | undefined {
    if (!desde && !hasta) return undefined;

    // Los filtros son días contables (YYYY-MM-DD) interpretados en convención UTC medianoche,
    // consistente con parsearFechaSoloDia/hoyOperacion. Se aplica rango inclusivo sobre creadoEn.
    const rango: Prisma.DateTimeFilter = {};

    if (desde) {
      const desdeFecha = parsearFechaSoloDia(desde);
      rango.gte = inicioDeDiaUtc(desdeFecha);
    }

    if (hasta) {
      const hastaFecha = parsearFechaSoloDia(hasta);
      rango.lt = inicioDeDiaSiguienteUtc(hastaFecha);
    }

    if (desde && hasta && rango.gte && rango.lt && rango.gte >= rango.lt) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'La fecha desde no puede ser posterior a hasta',
      });
    }

    return rango;
  }
}
