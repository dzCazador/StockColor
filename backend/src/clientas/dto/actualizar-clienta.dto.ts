import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

function recortarTexto(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function recortarOpcional(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const recortado = value.trim();
  return recortado.length === 0 ? undefined : recortado;
}

export class ActualizarClientaDto {
  @ApiPropertyOptional({ example: 'María Pérez' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarTexto(value))
  @MinLength(1)
  nombre?: string;

  @ApiPropertyOptional({ example: 'Mary' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarOpcional(value))
  alias?: string;

  @ApiPropertyOptional({ example: '11-5555-5555' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => recortarOpcional(value))
  telefono?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
