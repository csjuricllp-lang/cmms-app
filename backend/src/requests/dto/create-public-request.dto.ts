import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { RequestCondition } from './request.dto';

export class CreatePublicRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  organizationId: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  assetId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  locationId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  departmentId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  departmentLocationId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  guestName?: string;

  @IsString()
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  guestEmail?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  guestPhone?: string;

  @IsString()
  @IsOptional()
  @Matches(/^\/files\//, {
    message: 'imageUrl must be a valid server-relative file path.',
  })
  imageUrl?: string;

  @IsString()
  @IsOptional()
  @Matches(/^\/files\//, {
    message: 'documentUrl must be a valid server-relative file path.',
  })
  documentUrl?: string;

  @IsEnum(RequestCondition)
  @IsOptional()
  condition?: RequestCondition;
}
