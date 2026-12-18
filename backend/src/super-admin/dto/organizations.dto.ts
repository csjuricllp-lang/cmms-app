import {
  IsString,
  IsEnum,
  IsOptional,
  IsNotEmpty,
  IsIn,
  IsInt,
  Min,
  Max,
  IsArray,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateOrganizationDto {
  @IsString()
  @IsNotEmpty()
  name: string;
}

export class UpdateOrganizationStatusDto {
  @IsEnum([
    'ACTIVE',
    'SUSPENDED',
    'PENDING_DELETION',
    'PENDING_APPROVAL',
    'ARCHIVED',
  ])
  status:
    | 'ACTIVE'
    | 'SUSPENDED'
    | 'PENDING_DELETION'
    | 'PENDING_APPROVAL'
    | 'ARCHIVED';

  @IsString()
  @IsOptional()
  reason?: string;
}

export class SuspendOrganizationDto {
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class UpdateOrganizationPlanDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  plan?: string;

  @IsOptional()
  @IsIn(['TRIAL', 'ACTIVE', 'CANCELLED'])
  status?: 'TRIAL' | 'ACTIVE' | 'CANCELLED';

  /** ISO date; null or '' removes the end date (open-ended access). */
  @IsOptional()
  @ValidateIf((o, v) => v !== null && v !== '')
  @IsString()
  accessEndsAt?: string | null;

  @IsOptional()
  @ValidateIf((o, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(100000)
  maxUsers?: number | null;

  @IsOptional()
  @ValidateIf((o, v) => v !== null)
  @IsInt()
  @Min(1)
  @Max(1000000)
  maxAssets?: number | null;
}

export class UpdateModulesDto {
  @IsArray()
  @IsString({ each: true })
  modules: string[];
}

export class HardDeleteOrganizationDto {
  @IsString()
  @IsNotEmpty()
  confirmationName: string;
}
