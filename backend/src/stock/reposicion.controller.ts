import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { StockService } from './stock.service.js';
import { ListarReposicionDto } from './dto/listar-reposicion.dto.js';
import { ExportarReposicionDto } from './dto/exportar-reposicion.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { hoyOperacion } from '../common/fechas.js';

@ApiTags('Reposición')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/reposicion')
export class ReposicionController {
  constructor(private readonly stock: StockService) {}

  @Get()
  @ApiOperation({ summary: 'Lista variantes con faltante de stock para reposición' })
  async listar(@Query() query: ListarReposicionDto) {
    const resultado = await this.stock.listarReposicion(query);
    return { success: true, data: resultado.data, meta: resultado.meta };
  }

  @Get('export')
  @ApiOperation({ summary: 'Exporta la reposición filtrada como CSV' })
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportar(@Query() query: ExportarReposicionDto, @Res({ passthrough: true }) res: Response) {
    const csv = await this.stock.exportarReposicionCsv(query);
    // Fecha de negocio en zona Argentina (no UTC) para nombrar el archivo.
    const fecha = hoyOperacion().toISOString().slice(0, 10);
    res.setHeader('Content-Disposition', `attachment; filename="reposicion-${fecha}.csv"`);
    return csv;
  }
}
