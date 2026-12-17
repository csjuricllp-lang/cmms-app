import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
} from 'class-validator';

export class HandoverUserDto {
  @IsString()
  @IsOptional()
  targetUserId?: string;

  @IsEmail()
  @IsOptional()
  inviteEmail?: string;

  @IsString()
  @IsOptional()
  inviteName?: string;

  @IsString()
  @IsOptional()
  inviteRoleId?: string;

  @IsBoolean()
  @IsOptional()
  transferOwnerRole?: boolean;

  @IsBoolean()
  @IsOptional()
  deactivate?: boolean;

  @IsString()
  @IsOptional()
  deactivationReason?: string;
}
