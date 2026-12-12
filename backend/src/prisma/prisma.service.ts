import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * PrismaClient se conecta de forma lazy en la primera consulta. Evitamos conectar
 * en la inicialización del módulo para que la app pueda construirse sin una base de datos accesible.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    // Intencionalmente sin $connect(): la conexión ocurre de forma lazy en el primer uso.
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
