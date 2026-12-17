import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsArray,
  ValidateNested,
  ArrayMinSize,
  MaxLength,
  Matches,
  IsNumber,
  Min,
  Max,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';

export class HierarchyTierItemDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Tier name must not be empty or whitespace' })
  @MaxLength(255)
  name: string;

  @IsString()
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  address?: string;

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
  @MaxLength(100)
  timezone?: string;

  @IsIn(['OPERATIONAL', 'DOWN', 'PENDING_APPROVAL', 'MAINTENANCE', 'STANDBY', 'DECOMMISSIONED', 'DISPOSED'])
  @IsOptional()
  status?: string;

  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'NONE'])
  @IsOptional()
  priority?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  imageUrl?: string;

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
}

export class CreateHierarchyDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  rootParentId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HierarchyTierItemDto)
  @ArrayMinSize(1)
  tiers: HierarchyTierItemDto[];

  @IsString()
  @IsOptional()
  @MaxLength(500)
  address?: string;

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
}
