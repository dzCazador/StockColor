import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProductCategory } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListarReposicionDto {
  @ApiPropertyOptional({ description: 'Filtrar por marca (contiene, sin distinguir mayúsculas)' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  marca?: string;

  @ApiPropertyOptional({ enum: ProductCategory, description: 'Filtrar por categoría' })
  @IsOptional()
  @IsEnum(ProductCategory)
  categoria?: ProductCategory;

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
