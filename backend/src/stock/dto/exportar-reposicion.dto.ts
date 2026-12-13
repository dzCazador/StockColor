import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProductCategory } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class ExportarReposicionDto {
  @ApiPropertyOptional({ description: 'Filtrar por marca (contiene, sin distinguir mayúsculas)' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  marca?: string;

  @ApiPropertyOptional({ enum: ProductCategory, description: 'Filtrar por categoría' })
  @IsOptional()
  @IsEnum(ProductCategory)
  categoria?: ProductCategory;
}
