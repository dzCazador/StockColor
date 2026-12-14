import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';

function recortarOpcional(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const recortado = value.trim();
  return recortado.length === 0 ? undefined : recortado;
}

export class ActualizarVarianteDto {
  @ApiPropertyOptional({
    example: 10,
    type: 'integer',
    description: 'Stock actual (entero, puede ser negativo)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  stockActual?: number;

  @ApiPropertyOptional({
    example: 5,
    type: 'integer',
    description: 'Stock deseado (entero >= 0)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  stockDeseado?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional({ example: 'SKU-001' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarOpcional(value))
  @MaxLength(50)
  sku?: string | null;
}
