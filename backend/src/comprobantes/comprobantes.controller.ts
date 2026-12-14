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
import { ComprobantesService } from './comprobantes.service.js';
import { CrearComprobanteDto } from './dto/crear-comprobante.dto.js';
import { ListarComprobantesDto } from './dto/listar-comprobantes.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';

const parsearUuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({ code: 'VALIDATION_ERROR', message: 'El id debe ser un UUID válido' }),
});

@ApiTags('Comprobantes')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/clientas/:id/comprobantes')
export class ComprobantesClienteController {
  constructor(private readonly comprobantes: ComprobantesService) {}

  @Post()
  @ApiOperation({ summary: 'Crea un remito/comprobante de compra para una clienta' })
  async crear(
    @Param('id', parsearUuidPipe) clienteId: string,
    @Body() dto: CrearComprobanteDto,
    @CurrentUser() user: UsuarioAutenticado,
  ) {
    const resultado = await this.comprobantes.crear(clienteId, dto, user.sub);
    return { success: true, data: resultado };
  }

  @Get()
  @ApiOperation({ summary: 'Lista comprobantes de una clienta' })
  async listar(
    @Param('id', parsearUuidPipe) clienteId: string,
    @Query() query: ListarComprobantesDto,
  ) {
    const resultado = await this.comprobantes.listarPorClienta(clienteId, query);
    return { success: true, data: resultado.data, meta: resultado.meta };
  }
}

@ApiTags('Comprobantes')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/comprobantes')
export class ComprobantesController {
  constructor(private readonly comprobantes: ComprobantesService) {}

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un comprobante por ID' })
  async obtenerPorId(@Param('id', parsearUuidPipe) id: string) {
    const data = await this.comprobantes.obtenerPorId(id);
    return { success: true, data };
  }
}
