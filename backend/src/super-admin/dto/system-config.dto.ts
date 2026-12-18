import {
  IsBoolean,
  IsString,
  IsOptional,
  IsInt,
  IsNumber,
  Min,
  Max,
  MaxLength,
} from 'class-validator';

export class UpdateSystemConfigDto {
  @IsBoolean()
  @IsOptional()
  maintenanceMode?: boolean;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  maintenanceMessage?: string;

  @IsBoolean()
  @IsOptional()
  allowPublicRegistration?: boolean;

  @IsInt()
  @Min(1)
  @Max(500)
  @IsOptional()
  maxUploadSizeMb?: number;

  @IsNumber()
  @IsOptional()
  sessionTimeoutHours?: number;

  @IsBoolean()
  @IsOptional()
  enforceSubscriptionBilling?: boolean;
}

export class SetMaintenanceModeDto {
  @IsBoolean()
  enabled: boolean;
}
