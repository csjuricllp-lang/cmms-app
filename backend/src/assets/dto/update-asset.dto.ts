import { PartialType } from '@nestjs/mapped-types';
import { CreateAssetDto } from './create-asset.dto';
import {
  IsOptional,
  IsString,
  IsBoolean,
  IsInt,
  MaxLength,
  Matches,
  ValidateIf,
} from 'class-validator';

export class UpdateAssetDto extends PartialType(CreateAssetDto) {
  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @Matches(/\S/, { message: 'Asset name cannot be empty or whitespace' })
  @MaxLength(255)
  name?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(1000)
  statusChangeReason?: string;

  @ValidateIf((o, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(100)
  locationId?: string | null;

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

  @IsOptional()
  @IsInt()
  version?: number;

  @IsOptional()
  @IsString()
  deferralMode?: 'FIXED' | 'INDEFINITE';

  @IsOptional()
  @IsInt()
  deferralValue?: number;

  @IsOptional()
  @IsString()
  deferralUnit?: 'DAYS' | 'WEEKS' | 'MONTHS';

  @IsOptional()
  @IsString()
  deferredUntil?: string;
}
