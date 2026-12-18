import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateSupportTicketDto {
  @IsString()
  @MinLength(3, { message: 'The subject must be at least 3 characters' })
  @MaxLength(150)
  subject: string;

  @IsString()
  @IsNotEmpty({ message: 'Describe the problem' })
  @MaxLength(5000)
  message: string;

  @IsOptional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH'])
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';
}

export class ReplySupportTicketDto {
  @IsString()
  @IsNotEmpty({ message: 'Write a message' })
  @MaxLength(5000)
  content: string;
}
