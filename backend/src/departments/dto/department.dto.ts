import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

/**
 * Derives the default department code from the first 4 alphanumeric characters
 * of the department name in uppercase (padded only if fewer than 2 characters).
 */
export function deriveDefaultDepartmentCode(name: string): string {
  const cleaned = String(name || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  const code = cleaned.slice(0, 4);
  if (code.length < 2) {
    return `${code}DP`.slice(0, 2);
  }
  return code;
}

export class CreateDepartmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name: string;

  @IsString()
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() !== ''
      ? value.trim().toUpperCase()
      : undefined,
  )
  @Matches(/^[A-Z0-9]{2,4}$/, {
    message:
      'Department code must be 2 to 4 uppercase letters or digits (e.g. PROD, QCTL, IT).',
  })
  code?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsBoolean()
  @IsOptional()
  isMaintenance?: boolean;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateDepartmentDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name?: string;

  @IsString()
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z0-9]{2,4}$/, {
    message:
      'Department code must be 2 to 4 uppercase letters or digits (e.g. PROD, QCTL, IT).',
  })
  code?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsBoolean()
  @IsOptional()
  isMaintenance?: boolean;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

