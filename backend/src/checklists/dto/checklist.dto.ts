import {
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
  IsIn,
  IsInt,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

// Database enum values, plus BOOLEAN which some built-in templates use (stored as CHECKBOX)
export const CHECKLIST_ITEM_TYPES = [
  'CHECKBOX',
  'PASS_FAIL',
  'TEXT_INPUT',
  'NUMBER',
  'METER_READING',
  'SELECT',
  'STATUS',
  'TEXT',
  'INSPECTION',
  'MULTIPLE_CHOICE',
  'METER',
  'SIGNATURE',
  'WARNING',
  'MULTISELECT',
  'BOOLEAN',
];

class CreateChecklistItemDto {
  @IsString()
  @IsNotEmpty()
  task: string;

  @IsBoolean()
  @IsOptional()
  isRequired?: boolean;

  @IsIn(CHECKLIST_ITEM_TYPES)
  @IsOptional()
  type?: string;

  // The checklist builder sends the item type as `dataType` (the column name)
  @IsIn(CHECKLIST_ITEM_TYPES)
  @IsOptional()
  dataType?: string;

  @IsInt()
  @Min(0)
  @IsOptional()
  order?: number;

  @IsBoolean()
  @IsOptional()
  failTriggerWO?: boolean;

  @IsOptional()
  options?: any;

  @IsString()
  @IsOptional()
  instruction?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  instructionPhotos?: string[];

  @IsString()
  @IsOptional()
  instructionUrlTitle?: string;

  @IsString()
  @IsOptional()
  instructionUrl?: string;

  @IsBoolean()
  @IsOptional()
  requireNotes?: boolean;

  @IsBoolean()
  @IsOptional()
  requirePhoto?: boolean;

  @IsBoolean()
  @IsOptional()
  requireUrl?: boolean;
}

export class CreateChecklistDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateChecklistItemDto)
  items: CreateChecklistItemDto[];
}

export class UpdateChecklistDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateChecklistItemDto)
  @IsOptional()
  items?: CreateChecklistItemDto[];
}
