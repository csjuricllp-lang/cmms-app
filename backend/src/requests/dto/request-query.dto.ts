import {
  IsOptional,
  IsString,
  IsEnum,
  IsNumber,
  Min,
  Max,
  IsDateString,
  MaxLength,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';

export enum RequestSortField {
  REQUEST_NUMBER = 'requestNumber',
  SERIAL = 'serial',
  TITLE = 'title',
  PRIORITY = 'priority',
  CONDITION = 'condition',
  STATUS = 'status',
  CREATED_AT = 'createdAt',
  ASSET = 'asset',
  CATEGORY = 'category',
}

export class RequestQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  status?: string; // Comma-separated or single

  @IsOptional()
  @IsString()
  @MaxLength(255)
  priority?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  condition?: string; // Comma-separated or single condition

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(['OPEN', 'CLOSED', 'ALL'])
  scope?: 'OPEN' | 'CLOSED' | 'ALL' = 'OPEN';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  assetId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  locationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  assigneeId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  requesterId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  departmentId?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsEnum(RequestSortField)
  sortBy?: RequestSortField = RequestSortField.CREATED_AT;

  @IsOptional()
  @IsEnum(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc' = 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(200)
  limit?: number = 50;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

