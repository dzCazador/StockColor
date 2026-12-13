import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProductCategory } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

function parsearBooleano(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class ListarProductosDto {
  @ApiPropertyOptional({ description: 'Búsqueda por nombre, marca o color de variante' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  q?: string;

  @ApiPropertyOptional({ enum: ProductCategory, description: 'Filtrar por categoría' })
  @IsOptional()
  @IsEnum(ProductCategory)
  categoria?: ProductCategory;

  @ApiPropertyOptional({ description: 'Filtrar por estado activo del producto' })
  @IsOptional()
  @Transform(({ value }) => parsearBooleano(value))
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional({ description: 'Solo productos con variantes faltantes (faltante > 0)' })
  @IsOptional()
  @Transform(({ value }) => parsearBooleano(value))
  @IsBoolean()
  soloFaltante?: boolean;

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
