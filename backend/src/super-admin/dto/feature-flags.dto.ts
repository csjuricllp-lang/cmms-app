import { IsString, IsNotEmpty, IsEnum } from 'class-validator';

export class UpdateFeatureFlagStatusDto {
  @IsEnum(['ENABLED', 'DISABLED', 'BETA', 'SUNSET'])
  status: 'ENABLED' | 'DISABLED' | 'BETA' | 'SUNSET';
}

export class AddFeatureFlagOverrideDto {
  @IsString()
  @IsNotEmpty()
  organizationId: string;
}
