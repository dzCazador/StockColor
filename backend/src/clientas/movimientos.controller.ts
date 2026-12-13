import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MovimientosService } from './movimientos.service.js';
import { CrearMovimientoDto } from './dto/crear-movimiento.dto.js';
import { AnularMovimientoDto } from './dto/anular-movimiento.dto.js';
import { ListarMovimientosDto } from './dto/listar-movimientos.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';

const parsearUuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({ code: 'VALIDATION_ERROR', message: 'El id debe ser un UUID válido' }),
});

@ApiTags('Movimientos')
@ApiBearerAuth()
@Controller('api/clientas/:id/movimientos')
export class MovimientosClienteController {
  constructor(private readonly movimientos: MovimientosService) {}

  @Get()
  @Roles('ADMIN', 'CONSULTA')
  @ApiOperation({ summary: 'Lista movimientos de una clienta' })
  async listar(
    @Param('id', parsearUuidPipe) clienteId: string,
    @Query() query: ListarMovimientosDto,
  ) {
    const resultado = await this.movimientos.listarPorClienta(clienteId, query);
    return { success: true, data: resultado.data, meta: resultado.meta };
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Registra un movimiento en la cuenta corriente de una clienta' })
  async crear(
    @Param('id', parsearUuidPipe) clienteId: string,
    @Body() dto: CrearMovimientoDto,
    @CurrentUser() user: UsuarioAutenticado,
  ) {
    const data = await this.movimientos.crear(clienteId, dto, user.sub);
    return { success: true, data };
  }
}

@ApiTags('Movimientos')
@ApiBearerAuth()
@Controller('api/movimientos')
export class MovimientosController {
  constructor(private readonly movimientos: MovimientosService) {}

  @Get(':id')
  @Roles('ADMIN', 'CONSULTA')
  @ApiOperation({ summary: 'Obtiene un movimiento por id' })
  async obtenerPorId(@Param('id', parsearUuidPipe) id: string) {
    const data = await this.movimientos.obtenerPorId(id);
    return { success: true, data };
  }

  @Post(':id/anular')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Anula un movimiento creando un contraasiento' })
  async anular(
    @Param('id', parsearUuidPipe) id: string,
    @Body() dto: AnularMovimientoDto,
    @CurrentUser() user: UsuarioAutenticado,
  ) {
    const data = await this.movimientos.anular(id, dto, user.sub);
    return { success: true, data };
  }
}
