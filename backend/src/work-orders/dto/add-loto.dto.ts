import { IsArray, IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';

export class AddLOTODto {
  @IsNumber()
  @IsOptional()
  locksApplied?: number;

  @IsNumber()
  @IsOptional()
  tagsApplied?: number;

  @IsBoolean()
  @IsOptional()
  energyIsolated?: boolean;

  @IsBoolean()
  @IsOptional()
  lockVerified?: boolean;

  @IsBoolean()
  @IsOptional()
  tagVerified?: boolean;

  @IsBoolean()
  @IsOptional()
  energyVerified?: boolean;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @IsOptional()
  completedSteps?: { id: string; title: string; checked: boolean }[];
}
