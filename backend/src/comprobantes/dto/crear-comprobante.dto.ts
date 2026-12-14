import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

export class CrearComprobanteItemDto {
  @ApiProperty({ example: 'f3f9c4cb-9f4b-4b8f-a847-2a3d7d2e0a1b' })
  @IsUUID()
  varianteId!: string;

  @ApiProperty({ example: 2, description: 'Cantidad vendida (entero > 0)' })
  @IsInt()
  @Min(1)
  cantidad!: number;

  @ApiProperty({ example: 9400, description: 'Precio unitario (ARS)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  valorUnitario!: number;
}

export class CrearComprobanteDto {
  @ApiPropertyOptional({ example: '2026-12-14' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe tener formato YYYY-MM-DD' })
  fecha?: string;

  @ApiPropertyOptional({ example: '0001-00001234' })
  @IsOptional()
  @IsString()
  numero?: string;

  @ApiPropertyOptional({ example: 'Coloración y oxidante' })
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiProperty({ type: [CrearComprobanteItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CrearComprobanteItemDto)
  items!: CrearComprobanteItemDto[];
}
