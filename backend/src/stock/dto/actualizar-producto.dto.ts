import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProductCategory } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

function recortarTexto(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function recortarOpcional(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const recortado = value.trim();
  return recortado.length === 0 ? undefined : recortado;
}

export class ActualizarProductoDto {
  @ApiPropertyOptional({ example: 'Tinte profesional' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarTexto(value))
  @MinLength(1)
  @MaxLength(100)
  nombre?: string;

  @ApiPropertyOptional({ example: 'L\'Oréal' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarOpcional(value))
  @MaxLength(100)
  marca?: string | null;

  @ApiPropertyOptional({
    example: 9400,
    description: 'Precio del producto en ARS, mayor a 0, máximo 2 decimales',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  precio?: number | null;

  @ApiPropertyOptional({ enum: ProductCategory, example: ProductCategory.TINTURA })
  @IsOptional()
  @IsEnum(ProductCategory)
  categoria?: ProductCategory;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
