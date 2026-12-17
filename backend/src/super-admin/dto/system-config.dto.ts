import { IsBoolean, IsString, IsOptional, IsNumber } from 'class-validator';

export class UpdateSystemConfigDto {
  @IsBoolean()
  @IsOptional()
  maintenanceMode?: boolean;

  @IsString()
  @IsOptional()
  maintenanceMessage?: string;

  @IsBoolean()
  @IsOptional()
  allowPublicRegistration?: boolean;

  @IsNumber()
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
