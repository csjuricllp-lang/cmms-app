import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
  IsNumber,
  IsBoolean,
  IsArray,
  ValidateIf,
  Max,
  IsIn,
} from 'class-validator';

export enum FrequencyType {
  DAYS = 'DAYS',
  WEEKS = 'WEEKS',
  MONTHS = 'MONTHS',
  YEARS = 'YEARS',
  METER = 'METER',
  HYBRID = 'HYBRID',
}

export enum Priority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
  NONE = 'NONE',
}

export enum PMScheduleStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
}

export class CreatePMScheduleDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  woTitle?: string;

  @IsString()
  @IsOptional()
  woDescription?: string;

  @IsString()
  @IsOptional()
  imageUrl?: string;

  @IsString()
  @IsNotEmpty()
  assetId: string;

  @IsString()
  @IsOptional()
  locationId?: string;

  @IsString()
  @IsOptional()
  checklistId?: string;

  @IsString()
  @IsOptional()
  assignedToId?: string;

  @IsString()
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  teamId?: string;

  @IsOptional()
  additionalWorkers?: any;

  @IsEnum(Priority)
  @IsOptional()
  priority?: Priority;

  @IsNumber()
  @IsOptional()
  durationHours?: number;

  @IsBoolean()
  @IsOptional()
  requiresSignature?: boolean;

  @IsBoolean()
  @IsOptional()
  requiresLOTO?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requiredToolIds?: string[];

  @IsEnum(FrequencyType)
  @IsNotEmpty()
  frequencyType: FrequencyType;

  @ValidateIf((o) => o.frequencyType !== FrequencyType.METER)
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  frequencyValue?: number;

  @ValidateIf((o) => o.frequencyType !== FrequencyType.METER)
  @IsNotEmpty()
  @IsDateString()
  nextDueDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string | null;

  @IsOptional()
  isActive?: boolean;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  advanceNoticeDays?: number;

  /** For HYBRID PMs: the unit of the calendar side (frequencyValue of these). */
  @IsIn(['DAYS', 'WEEKS', 'MONTHS', 'YEARS'])
  @IsOptional()
  hybridTimeUnit?: string;

  @IsOptional()
  isFloating?: boolean;

  @IsOptional()
  isSeasonal?: boolean;

  @IsInt()
  @IsOptional()
  startMonth?: number;

  @IsInt()
  @IsOptional()
  endMonth?: number;

  @IsString()
  @IsOptional()
  meterId?: string;

  @IsNumber()
  @IsOptional()
  meterInterval?: number;

  @IsDateString()
  @IsOptional()
  lastGenerated?: string;

  @IsOptional()
  plannedParts?: { partId: string; quantity: number }[];

  @IsOptional()
  plannedTasks?: { task: string; order: number }[];

  @IsOptional()
  tasks?: any[];

  @IsString()
  @IsOptional()
  dueDateTime?: string;

  @IsString()
  @IsOptional()
  createWOType?: string;

  @IsInt()
  @IsOptional()
  meterWODueValue?: number;

  @IsString()
  @IsOptional()
  meterWODueUnit?: string;

  @IsString()
  @IsOptional()
  meterTriggerType?: string;

  @IsOptional()
  assets?: {
    assetId: string;
    locationId?: string;
    meterId?: string;
    startDate?: string;
    assignedToId?: string;
  }[];

  @IsOptional()
  inactivePeriods?: { startDate: string; endDate: string; reason?: string }[];

  @IsString()
  @IsOptional()
  dueDateChangeReason?: string;

  @IsBoolean()
  @IsOptional()
  createNow?: boolean;

  @IsEnum(PMScheduleStatus)
  @IsOptional()
  status?: PMScheduleStatus;
}

export class UpdatePMScheduleDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  woTitle?: string;

  @IsString()
  @IsOptional()
  woDescription?: string;

  @IsString()
  @IsOptional()
  imageUrl?: string;

  @IsString()
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  locationId?: string;

  @IsString()
  @IsOptional()
  teamId?: string;

  @IsOptional()
  additionalWorkers?: any;

  @IsString()
  @IsOptional()
  checklistId?: string;

  @IsEnum(Priority)
  @IsOptional()
  priority?: Priority;

  @IsNumber()
  @IsOptional()
  durationHours?: number;

  @IsBoolean()
  @IsOptional()
  requiresSignature?: boolean;

  @IsBoolean()
  @IsOptional()
  requiresLOTO?: boolean;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requiredToolIds?: string[];

  @IsEnum(FrequencyType)
  @IsOptional()
  frequencyType?: FrequencyType;

  @IsInt()
  @Min(1)
  @IsOptional()
  frequencyValue?: number;

  @IsDateString()
  @IsOptional()
  nextDueDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string | null;

  @IsString()
  @IsOptional()
  assignedToId?: string;

  @IsOptional()
  isActive?: boolean;

  @IsInt()
  @Min(0)
  @Max(365)
  @IsOptional()
  advanceNoticeDays?: number;

  /** For HYBRID PMs: the unit of the calendar side (frequencyValue of these). */
  @IsIn(['DAYS', 'WEEKS', 'MONTHS', 'YEARS'])
  @IsOptional()
  hybridTimeUnit?: string;

  @IsOptional()
  isFloating?: boolean;

  @IsOptional()
  isSeasonal?: boolean;

  @IsInt()
  @IsOptional()
  startMonth?: number;

  @IsInt()
  @IsOptional()
  endMonth?: number;

  @IsString()
  @IsOptional()
  meterId?: string;

  @IsNumber()
  @IsOptional()
  meterInterval?: number;

  @IsDateString()
  @IsOptional()
  lastGenerated?: string;

  @IsString()
  @IsOptional()
  dueDateTime?: string;

  @IsString()
  @IsOptional()
  createWOType?: string;

  @IsInt()
  @IsOptional()
  meterWODueValue?: number;

  @IsString()
  @IsOptional()
  meterWODueUnit?: string;

  @IsString()
  @IsOptional()
  meterTriggerType?: string;

  @IsOptional()
  inactivePeriods?: { startDate: string; endDate: string; reason?: string }[];

  @IsString()
  @IsOptional()
  dueDateChangeReason?: string;

  @IsBoolean()
  @IsOptional()
  createNow?: boolean;

  @IsEnum(PMScheduleStatus)
  @IsOptional()
  status?: PMScheduleStatus;

  @IsOptional()
  plannedParts?: { partId: string; quantity: number }[];

  @IsOptional()
  plannedTasks?: { task: string; order: number }[];

  @IsOptional()
  tasks?: any[];

  @IsString()
  @IsOptional()
  assetId?: string;

  @IsOptional()
  assets?: {
    assetId: string;
    locationId?: string;
    meterId?: string;
    startDate?: string;
    assignedToId?: string;
  }[];
}

export class MergePMSchedulesDto {
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  scheduleIds: string[];

  @IsDateString()
  @IsNotEmpty()
  targetDate: string;

  @IsString()
  @IsOptional()
  assignedToId?: string;

  @IsString()
  @IsOptional()
  bundleNote?: string;
}

export class RevertMergePMSchedulesDto {
  @IsArray()
  items: {
    id: string;
    nextDueDate: string | null;
    assignedToId?: string | null;
  }[];
}

