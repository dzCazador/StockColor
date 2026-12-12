import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

type EstadoBaseDeDatos = 'ok' | 'down';

interface RespuestaSalud {
  status: 'ok' | 'degraded';
  database: EstadoBaseDeDatos;
}

@ApiTags('Salud')
@Controller('api/health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Verifica el estado de la API y la base de datos' })
  async check(): Promise<RespuestaSalud> {
    try {
      await this.prisma.$queryRawUnsafe('SELECT 1');
      return { status: 'ok', database: 'ok' };
    } catch {
      return { status: 'degraded', database: 'down' };
    }
  }
}
