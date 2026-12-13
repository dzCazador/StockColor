import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StockService } from './stock.service.js';
import { CrearMovimientoStockDto } from './dto/crear-movimiento-stock.dto.js';
import { ListarMovimientosStockDto } from './dto/listar-movimientos-stock.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';

@ApiTags('Stock')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/stock/movimientos')
export class StockMovimientosController {
  constructor(private readonly stock: StockService) {}

  @Post()
  @ApiOperation({ summary: 'Registra un movimiento de stock' })
  async crear(@Body() dto: CrearMovimientoStockDto, @CurrentUser() user: UsuarioAutenticado) {
    const data = await this.stock.crearMovimientoStock(dto, user.sub);
    return { success: true, data };
  }

  @Get()
  @ApiOperation({ summary: 'Lista movimientos de stock' })
  async listar(@Query() query: ListarMovimientosStockDto) {
    const resultado = await this.stock.listarMovimientosStock(query);
    return { success: true, data: resultado.data, meta: resultado.meta };
  }
}
