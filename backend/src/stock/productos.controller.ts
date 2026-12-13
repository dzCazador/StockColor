import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StockService } from './stock.service.js';
import { CrearProductoDto } from './dto/crear-producto.dto.js';
import { ActualizarProductoDto } from './dto/actualizar-producto.dto.js';
import { ListarProductosDto } from './dto/listar-productos.dto.js';
import { CrearVarianteDto } from './dto/crear-variante.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';

const parsearUuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({ code: 'VALIDATION_ERROR', message: 'El id debe ser un UUID válido' }),
});

@ApiTags('Productos')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/productos')
export class ProductosController {
  constructor(private readonly stock: StockService) {}

  @Get()
  @ApiOperation({ summary: 'Lista productos con sus variantes' })
  async listar(@Query() query: ListarProductosDto) {
    const resultado = await this.stock.listarProductos(query);
    return { success: true, data: resultado.data, meta: resultado.meta };
  }

  @Post()
  @ApiOperation({ summary: 'Crea un producto' })
  async crear(@Body() dto: CrearProductoDto, @CurrentUser() user: UsuarioAutenticado) {
    const data = await this.stock.crearProducto(dto, user.sub);
    return { success: true, data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un producto por id con sus variantes' })
  async obtenerPorId(@Param('id', parsearUuidPipe) id: string) {
    const data = await this.stock.obtenerProductoPorId(id);
    return { success: true, data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza un producto' })
  async actualizar(
    @Param('id', parsearUuidPipe) id: string,
    @Body() dto: ActualizarProductoDto,
    @CurrentUser() user: UsuarioAutenticado,
  ) {
    const data = await this.stock.actualizarProducto(id, dto, user.sub);
    return { success: true, data };
  }

  @Post(':id/variantes')
  @ApiOperation({ summary: 'Crea una variante para un producto' })
  async crearVariante(
    @Param('id', parsearUuidPipe) id: string,
    @Body() dto: CrearVarianteDto,
    @CurrentUser() user: UsuarioAutenticado,
  ) {
    const data = await this.stock.crearVariante(id, dto, user.sub);
    return { success: true, data };
  }
}
