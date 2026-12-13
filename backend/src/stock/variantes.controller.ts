import {
  BadRequestException,
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StockService } from './stock.service.js';
import { ActualizarVarianteDto } from './dto/actualizar-variante.dto.js';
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
