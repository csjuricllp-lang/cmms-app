import {
  IsOptional,
  IsString,
  IsEnum,
  IsDateString,
  IsBoolean,
  MaxLength,
} from 'class-validator';
import { Priority } from '@prisma/client';

export class ApproveRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  assignedToId?: string;

  @IsEnum(Priority)
  @IsOptional()
  priority?: Priority;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  assignedTeamId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  checklistId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  estimatedHours?: string;

  @IsOptional()
  @IsBoolean()
  signatureRequired?: boolean;
}
