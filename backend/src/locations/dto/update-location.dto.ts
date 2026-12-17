import {
  IsOptional,
  IsString,
  IsIn,
  IsNumber,
  Min,
  Max,
  MaxLength,
  IsArray,
  ValidateIf,
  Matches,
} from 'class-validator';

export class UpdateLocationDto {
  @IsString()
  @IsOptional()
  @Matches(/\S/, { message: 'name must not be empty or whitespace' })
  @MaxLength(255)
  name?: string;

  @ValidateIf((o) => o.description !== null && o.description !== undefined)
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ValidateIf((o) => o.address !== null && o.address !== undefined)
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @IsIn(['SITE', 'BUILDING', 'FLOOR', 'AREA', 'ROOM', 'EQUIPMENT_GROUP'])
  @IsOptional()
  type?: string;

  @IsIn(['OPERATIONAL', 'DOWN', 'PENDING_APPROVAL', 'MAINTENANCE', 'STANDBY', 'DECOMMISSIONED', 'DISPOSED'])
  @IsOptional()
  status?: any;

  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'NONE'])
  @IsOptional()
  priority?: any;

  @ValidateIf((o) => o.parentId !== null && o.parentId !== undefined)
  @IsString()
  @MaxLength(100)
  parentId?: string | null;

  @ValidateIf((o) => o.latitude !== null && o.latitude !== undefined)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ValidateIf((o) => o.longitude !== null && o.longitude !== undefined)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @ValidateIf((o) => o.imageUrl !== null && o.imageUrl !== undefined)
  @IsString()
  @MaxLength(500)
  imageUrl?: string | null;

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

  @ValidateIf((o) => o.customerId !== null && o.customerId !== undefined)
  @IsString()
  @MaxLength(100)
  customerId?: string | null;

  @IsNumber()
  @IsOptional()
  version?: number;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  childLocationIds?: string[];
}

