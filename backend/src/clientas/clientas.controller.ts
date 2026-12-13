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
import { ClientasService } from './clientas.service.js';
import { CrearClientaDto } from './dto/crear-clienta.dto.js';
import { ActualizarClientaDto } from './dto/actualizar-clienta.dto.js';
import { ListarClientasDto } from './dto/listar-clientas.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';

const parsearUuidPipe = new ParseUUIDPipe({
  exceptionFactory: () =>
    new BadRequestException({ code: 'VALIDATION_ERROR', message: 'El id debe ser un UUID válido' }),
});

@ApiTags('Clientas')
@ApiBearerAuth()
@Controller('api/clientas')
export class ClientasController {
  constructor(private readonly clientas: ClientasService) {}

  @Get()
  @Roles('ADMIN', 'CONSULTA')
  @ApiOperation({ summary: 'Lista clientas con saldo y último movimiento' })
  async listar(@Query() query: ListarClientasDto) {
    const resultado = await this.clientas.listar(query);
    return { success: true, data: resultado.data, meta: resultado.meta };
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Crea una clienta' })
  async crear(@Body() dto: CrearClientaDto, @CurrentUser() user: UsuarioAutenticado) {
    const data = await this.clientas.crear(dto, user.sub);
    return { success: true, data };
  }

  @Get(':id')
  @Roles('ADMIN', 'CONSULTA')
  @ApiOperation({ summary: 'Obtiene una clienta por id' })
  async obtenerPorId(@Param('id', parsearUuidPipe) id: string) {
    const data = await this.clientas.obtenerPorId(id);
    return { success: true, data };
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Actualiza una clienta' })
  async actualizar(
    @Param('id', parsearUuidPipe) id: string,
    @Body() dto: ActualizarClientaDto,
    @CurrentUser() user: UsuarioAutenticado,
  ) {
    const data = await this.clientas.actualizar(id, dto, user.sub);
    return { success: true, data };
  }
}
