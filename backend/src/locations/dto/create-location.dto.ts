import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsIn,
  IsNumber,
  Min,
  Max,
  MaxLength,
  IsArray,
  Matches,
} from 'class-validator';

export class CreateLocationDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'name must not be empty or whitespace' })
  @MaxLength(255)
  name: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  address?: string;

  @IsIn(['SITE', 'BUILDING', 'FLOOR', 'AREA', 'ROOM', 'EQUIPMENT_GROUP'])
  @IsOptional()
  type?: string;

  @IsIn(['OPERATIONAL', 'DOWN', 'PENDING_APPROVAL', 'MAINTENANCE', 'STANDBY', 'DECOMMISSIONED', 'DISPOSED'])
  @IsOptional()
  status?: any;

  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'NONE'])
  @IsOptional()
  priority?: any;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  parentId?: string;

  @IsNumber()
  @IsOptional()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsNumber()
  @IsOptional()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  imageUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  timezone?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  workerIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  teamIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  vendorIds?: string[];

  @IsString()
  @IsOptional()
  @MaxLength(100)
  customerId?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  childLocationIds?: string[];
}

