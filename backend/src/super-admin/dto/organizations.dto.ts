import { IsString, IsEnum, IsOptional, IsNotEmpty } from 'class-validator';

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

export class UpdateOrganizationTierDto {
  @IsString()
  @IsNotEmpty()
  planId: string;
}

export class HardDeleteOrganizationDto {
  @IsString()
  @IsNotEmpty()
  confirmationName: string;
}
