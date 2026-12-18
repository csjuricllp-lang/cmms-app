import {
  IsString,
  IsNotEmpty,
  IsBoolean,
  IsOptional,
  MinLength,
} from 'class-validator';

export class SuspendUserDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(10, {
    message: 'Suspension reason must be at least 10 characters',
  })
  reason: string;
}

export class ToggleTesterDto {
  @IsBoolean()
  isTester: boolean;
}

export class SignOutSessionDto {
  @IsString()
  @IsNotEmpty()
  sessionId: string;
}

export class AssignOrganizationDto {
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @IsOptional()
  @IsString()
  roleName?: string;
}
