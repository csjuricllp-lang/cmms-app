import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsArray,
  ValidateNested,
  ArrayMinSize,
  MaxLength,
  Matches,
  IsIn,
  IsBoolean,
  IsNumber,
  IsDateString,
  IsObject,
  IsInt,
  Min,
  Max,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AssetHierarchyTierItemDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Asset tier name must not be empty or whitespace' })
  @MaxLength(255)
  name: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsIn([
    'OPERATIONAL',
    'DOWN',
    'MAINTENANCE',
    'STANDBY',
    'DECOMMISSIONED',
    'DISPOSED',
  ])
  status?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  criticality?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  brand?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  model?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  serialNumber?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  qrCode?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  barCode?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  category?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  categoryId?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(1000)
  imageUrl?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsNumber()
  @Min(0)
  @Max(1000000000)
  purchasePrice?: number;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsNumber()
  @Min(0)
  @Max(1000000000)
  replacementCost?: number;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsNumber()
  @Min(0)
  @Max(1000000000)
  residualValue?: number;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsDateString()
  purchaseDate?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsDateString()
  warrantyExpiry?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsDateString()
  placedInServiceDate?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  @Max(100)
  usefulLifeYears?: number;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  locationId?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  assignedToId?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  teamId?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsArray()
  @IsString({ each: true })
  additionalWorkerIds?: string[];

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  vendorId?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  customerId?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsObject()
  specifications?: Record<string, any>;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsBoolean()
  isMobile?: boolean;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsArray()
  parts?: Array<{ partId: string; quantityNeeded?: number }>;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(0)
  parentTierIndex?: number;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsArray()
  attachments?: Array<{
    filename: string;
    url: string;
    mimeType?: string;
    size?: number;
  }>;
}

export class CreateAssetHierarchyDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  rootParentAssetId?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AssetHierarchyTierItemDto)
  @ArrayMinSize(1)
  tiers: AssetHierarchyTierItemDto[];

  @IsString()
  @IsOptional()
  @MaxLength(100)
  locationId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  assignedToId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  teamId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  vendorId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  customerId?: string;

  @IsObject()
  @IsOptional()
  specifications?: Record<string, any>;
}

