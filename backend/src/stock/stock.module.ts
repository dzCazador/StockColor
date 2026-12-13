import { Module } from '@nestjs/common';
import { ProductosController } from './productos.controller.js';
import { VariantesController } from './variantes.controller.js';
import { StockMovimientosController } from './stock-movimientos.controller.js';
import { ReposicionController } from './reposicion.controller.js';
import { StockService } from './stock.service.js';

@Module({
  controllers: [ProductosController, VariantesController, StockMovimientosController, ReposicionController],
  providers: [StockService],
})
export class StockModule {}
