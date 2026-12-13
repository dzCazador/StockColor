import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LedgerEntryType, PaymentMethod } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

export class CrearMovimientoDto {
  @ApiPropertyOptional({
    example: '2026-12-12',
    description: 'Fecha contable YYYY-MM-DD (default: hoy UTC)',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  fecha?: string;

  @ApiProperty({ enum: ['COMPRA', 'PAGO', 'AJUSTE'] })
  @IsEnum(LedgerEntryType)
  tipo!: LedgerEntryType;

  @ApiProperty({ example: 'Coloración + oxidante' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(1)
  concepto!: string;

  @ApiProperty({
    example: 40000,
    description: 'Importe absoluto, mayor a 0, máximo 2 decimales',
  })
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  importe!: number;

  @ApiPropertyOptional({ enum: ['EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO', 'TARJETA', 'OTRO'] })
  @IsOptional()
  @IsEnum(PaymentMethod)
  medioPago?: PaymentMethod;

  @ApiPropertyOptional({ enum: ['SUMA', 'RESTA'], description: 'Solo para AJUSTE' })
  @IsOptional()
  @IsIn(['SUMA', 'RESTA'])
  direccion?: 'SUMA' | 'RESTA';

  @ApiPropertyOptional({ example: 'Nota opcional' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nota?: string;

  @ApiPropertyOptional({ example: '8b0fd7f6-5f6a-4d8f-9a2f-5cf8c95a5f11' })
  @IsOptional()
  @IsUUID()
  comprobanteId?: string;
}
