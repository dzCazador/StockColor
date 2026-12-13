import { ApiPropertyOptional } from '@nestjs/swagger';
import { StockMovementReason, StockMovementType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class ListarMovimientosStockDto {
  @ApiPropertyOptional({ description: 'Filtrar por variante' })
  @IsOptional()
  @IsUUID()
  varianteId?: string;

  @ApiPropertyOptional({ enum: ['ENTRADA', 'SALIDA', 'AJUSTE'] })
  @IsOptional()
  @IsEnum(StockMovementType)
  tipo?: StockMovementType;

  @ApiPropertyOptional({
    enum: ['COMPRA_PROVEEDOR', 'VENTA', 'AJUSTE_INVENTARIO', 'DEVOLUCION', 'OTRO'],
  })
  @IsOptional()
  @IsEnum(StockMovementReason)
  motivo?: StockMovementReason;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Fecha desde (YYYY-MM-DD, inclusive, día contable UTC)',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  desde?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Fecha hasta (YYYY-MM-DD, inclusive, día contable UTC)',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  hasta?: string;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset = 0;
}
