import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProductCategory } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

function recortarTexto(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function recortarOpcional(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const recortado = value.trim();
  return recortado.length === 0 ? undefined : recortado;
}

export class CrearProductoDto {
  @ApiProperty({ example: 'Tinte profesional' })
  @IsString()
  @Transform(({ value }) => recortarTexto(value))
  @MinLength(1)
  @MaxLength(100)
  nombre!: string;

  @ApiPropertyOptional({ example: 'L\'Oréal' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarOpcional(value))
  @MaxLength(100)
  marca?: string | null;

  @ApiProperty({ enum: ProductCategory, example: ProductCategory.TINTURA })
  @IsEnum(ProductCategory)
  categoria!: ProductCategory;
}
