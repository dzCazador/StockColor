import { Module } from '@nestjs/common';
import { ComprobantesClienteController, ComprobantesController } from './comprobantes.controller.js';
import { ComprobantesService } from './comprobantes.service.js';

@Module({
  controllers: [ComprobantesClienteController, ComprobantesController],
  providers: [ComprobantesService],
  exports: [ComprobantesService],
})
export class ComprobantesModule {}
