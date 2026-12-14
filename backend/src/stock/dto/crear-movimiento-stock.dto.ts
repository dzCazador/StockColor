import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StockMovementReason, StockMovementType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsIn, IsNumber, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class CrearMovimientoStockDto {
  @ApiProperty({ example: '8b0fd7f6-5f6a-4d8f-9a2f-5cf8c95a5f11' })
  @IsUUID()
  varianteId!: string;

  @ApiProperty({ enum: ['ENTRADA', 'SALIDA', 'AJUSTE'] })
  @IsEnum(StockMovementType)
  tipo!: StockMovementType;

  @ApiProperty({
    example: 3,
    type: 'integer',
    description: 'Cantidad absoluta (entero > 0). El servidor aplica el signo según tipo/dirección.',
  })
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  cantidad!: number;

  @ApiProperty({
    enum: ['COMPRA_PROVEEDOR', 'VENTA', 'AJUSTE_INVENTARIO', 'DEVOLUCION', 'OTRO'],
  })
  @IsEnum(StockMovementReason)
  motivo!: StockMovementReason;

  @ApiPropertyOptional({ enum: ['SUMA', 'RESTA'], description: 'Obligatoria solo para AJUSTE' })
  @IsOptional()
  @IsIn(['SUMA', 'RESTA'])
  direccion?: 'SUMA' | 'RESTA';

  @ApiPropertyOptional({ example: '8b0fd7f6-5f6a-4d8f-9a2f-5cf8c95a5f11' })
  @IsOptional()
  @IsUUID()
  comprobanteId?: string;

  @ApiPropertyOptional({ example: 'Ajuste por conteo físico' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  nota?: string;
}
