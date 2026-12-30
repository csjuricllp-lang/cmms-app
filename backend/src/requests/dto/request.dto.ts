import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Priority } from '@prisma/client';

export enum RequestStatus {
  TO_ACKNOWLEDGE = 'TO_ACKNOWLEDGE',
  TO_ALLOCATE = 'TO_ALLOCATE',
  ALLOCATED = 'ALLOCATED',
  UNDER_OBSERVATION = 'UNDER_OBSERVATION',
  PARTIALLY_CLOSED = 'PARTIALLY_CLOSED',
  PARTLY_RESOLVED = 'PARTLY_RESOLVED',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
}

export enum RequestCondition {
  BREAKDOWN = 'BREAKDOWN',
  UNSAFE = 'UNSAFE',
  DEGRADED = 'DEGRADED',
  INTERMITTENT = 'INTERMITTENT',
  RUNNING_OK = 'RUNNING_OK',
}

export class TransitionRequestStageDto {
  @IsEnum(RequestStatus, {
    message:
      'stage must be one of the following values: TO_ACKNOWLEDGE, TO_ALLOCATE, ALLOCATED, UNDER_OBSERVATION, PARTLY_RESOLVED, RESOLVED, CLOSED, CANCELLED',
  })
  @IsNotEmpty()
  stage: RequestStatus;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;

  /** New expected finish date (e.g. when spares will arrive). */
  @IsOptional()
  @IsDateString()
  expectedDate?: string;
}

export class CreateRequestDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  problem?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsString()
  @IsNotEmpty({ message: 'Asset is required when raising a request.' })
  @MaxLength(100)
  assetId: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  guestName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  guestEmail?: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  guestPhone?: string;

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
  @Matches(/^\/files\//, {
    message: 'imageUrl must be a valid server-relative file path.',
  })
  imageUrl?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\/files\//, {
    message: 'documentUrl must be a valid server-relative file path.',
  })
  documentUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  organizationId?: string;

  @IsEnum(Priority)
  @IsOptional()
  priority?: Priority;

  @IsEnum(RequestCondition)
  @IsOptional()
  condition?: RequestCondition;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  conditionRemark?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  relatedRequestId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  relatedRequestNumber?: string;
}

export class UpdateRequestDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  problem?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  assetId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  locationId?: string;

  @IsEnum(Priority)
  @IsOptional()
  priority?: Priority;

  @IsEnum(RequestCondition)
  @IsOptional()
  condition?: RequestCondition;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  conditionRemark?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  relatedRequestId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  relatedRequestNumber?: string;

  @IsString()
  @IsOptional()
  @Matches(/^\/files\//, {
    message: 'imageUrl must be a valid server-relative file path.',
  })
  imageUrl?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\/files\//, {
    message: 'documentUrl must be a valid server-relative file path.',
  })
  documentUrl?: string;
}

