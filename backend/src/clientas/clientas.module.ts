import { Module } from '@nestjs/common';
import { ClientasController } from './clientas.controller.js';
import { ClientasService } from './clientas.service.js';

@Module({
  controllers: [ClientasController],
  providers: [ClientasService],
})
export class ClientasModule {}
