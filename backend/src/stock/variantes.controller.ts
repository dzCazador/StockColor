import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StockService } from './stock.service.js';
import { ActualizarVarianteDto } from './dto/actualizar-variante.dto.js';
import { ListarMovimientosVarianteDto } from './dto/listar-movimientos-variante.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';

const parsearUuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({ code: 'VALIDATION_ERROR', message: 'El id debe ser un UUID válido' }),
});

@ApiTags('Variantes')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/variantes')
export class VariantesController {
  constructor(private readonly stock: StockService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene una variante por id con su producto' })
  async obtenerPorId(@Param('id', parsearUuidPipe) id: string) {
    const data = await this.stock.obtenerVariantePorId(id);
    return { success: true, data };
  }

  @Get(':id/movimientos')
  @ApiOperation({ summary: 'Lista movimientos de stock de una variante' })
  async listarMovimientos(
    @Param('id', parsearUuidPipe) id: string,
    @Query() query: ListarMovimientosVarianteDto,
  ) {
    const resultado = await this.stock.listarMovimientosPorVariante(id, query);
    return { success: true, data: resultado.data, meta: resultado.meta };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza una variante (stockDeseado, activo, sku)' })
  async actualizar(
    @Param('id', parsearUuidPipe) id: string,
    @Body() dto: ActualizarVarianteDto,
    @CurrentUser() user: UsuarioAutenticado,
  ) {
    const data = await this.stock.actualizarVariante(id, dto, user.sub);
    return { success: true, data };
  }
}
