import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';

function recortarOpcional(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const recortado = value.trim();
  return recortado.length === 0 ? undefined : recortado;
}

export class CrearVarianteDto {
  @ApiPropertyOptional({ example: '7.1' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarOpcional(value))
  @MaxLength(50)
  color?: string | null;

  @ApiPropertyOptional({ example: 60, description: 'Volumen en ml (entero)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  volumen?: number;

  @ApiPropertyOptional({ example: 'SKU-001' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarOpcional(value))
  @MaxLength(50)
  sku?: string | null;

  @ApiPropertyOptional({
    example: 3,
    description: 'Stock deseado (>= 0, máximo 2 decimales)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  stockDeseado?: number;
}
