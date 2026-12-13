import { Module } from '@nestjs/common';
import { ClientasController } from './clientas.controller.js';
import { ClientasService } from './clientas.service.js';
import { MovimientosClienteController, MovimientosController } from './movimientos.controller.js';
import { MovimientosService } from './movimientos.service.js';

@Module({
  controllers: [ClientasController, MovimientosClienteController, MovimientosController],
  providers: [ClientasService, MovimientosService],
})
export class ClientasModule {}
