import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsBoolean,
  ValidateIf,
} from 'class-validator';
import { Criticality } from '@prisma/client';

export class UpdateUserDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  jobTitle?: string;

  @IsString()
  @IsOptional()
  roleId?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  categories?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  skills?: string[];

  @ValidateIf((_, val) => val !== null && val !== undefined)
  @IsString()
  @IsOptional()
  shiftId?: string | null;

  @IsString()
  @IsOptional()
  departmentId?: string | null;

  @IsNumber()
  @IsOptional()
  hourlyRate?: number;

  @IsNumber()
  @IsOptional()
  companyRate?: number;

  @IsBoolean()
  @IsOptional()
  isExternal?: boolean;

  @IsBoolean()
  @IsOptional()
  isAdmin?: boolean;

  @IsArray()
  @IsEnum(Criticality, { each: true })
  @IsOptional()
  verifierClasses?: Criticality[];

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsString()
  @IsOptional()
  deactivationReason?: string;
}
