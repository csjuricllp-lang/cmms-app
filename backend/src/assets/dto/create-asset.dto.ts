import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsBoolean,
  IsNumber,
  IsDateString,
  IsObject,
  IsInt,
  IsArray,
  Min,
  Max,
  MaxLength,
  Matches,
  ValidateIf,
} from 'class-validator';

export class CreateAssetDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/\S/, { message: 'Asset name cannot be empty or whitespace' })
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

  // Manufacturing / Identity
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

  // Financial Tracking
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

  // Hierarchy & Assignment
  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  parentAssetId?: string | null;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  parentId?: string | null;

  @IsOptional()
  @IsBoolean()
  lockLocationToParent?: boolean;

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
  @IsNumber()
  @Min(0)
  @Max(100000)
  floorPlanX?: number;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsNumber()
  @Min(0)
  @Max(100000)
  floorPlanY?: number;

  // Flexible Data
  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsObject()
  specifications?: Record<string, any>;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsBoolean()
  isMobile?: boolean;

  // Lock-out / tag-out: the asset form always sends this flag
  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsBoolean()
  requiresLOTO?: boolean;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(5000)
  lockoutProcedure?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @Matches(/\S/, { message: 'locationId cannot be empty or whitespace' })
  @MaxLength(100)
  locationId?: string | null;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  vendorId?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  customerId?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsArray()
  parts?: Array<{ partId: string; quantityNeeded?: number }>;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsArray()
  attachments?: Array<{
    filename: string;
    url: string;
    mimeType?: string;
    size?: number;
  }>;
}
