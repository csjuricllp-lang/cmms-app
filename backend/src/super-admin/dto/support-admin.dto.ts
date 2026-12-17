import { IsString, IsNotEmpty, MinLength } from 'class-validator';

export class ImpersonateUserDto {
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(10, {
    message: 'Impersonation reason must be at least 10 characters',
  })
  reason: string;
}

export class ReplyToTicketDto {
  @IsString()
  @IsNotEmpty()
  content: string;
}
