import { Module } from '@nestjs/common';
import { ProductosController } from './productos.controller.js';
import { VariantesController } from './variantes.controller.js';
import { StockService } from './stock.service.js';

@Module({
  controllers: [ProductosController, VariantesController],
  providers: [StockService],
})
export class StockModule {}
