import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsNumber,
  IsBoolean,
  IsArray,
  IsInt,
  Min,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateVendorDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  // Blank means "no email" (stored as null); anything else must be an address.
  @ValidateIf((o) => o.email != null && String(o.email).trim() !== '')
  @IsEmail()
  email?: string | null;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  contactName?: string;

  @IsString()
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  hourlyRate?: number | null;

  @IsInt()
  @Min(0)
  @IsOptional()
  slaResponseHours?: number | null;

  @IsInt()
  @Min(0)
  @IsOptional()
  slaResolutionHours?: number | null;

  @IsBoolean()
  @IsOptional()
  isLocationBased?: boolean;

  @IsBoolean()
  @IsOptional()
  isFavorite?: boolean;

  @IsBoolean()
  @IsOptional()
  isPreferred?: boolean;

  @IsString()
  @IsOptional()
  verificationStatus?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  specialties?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  services?: string[];

  @IsInt()
  @Min(0)
  @IsOptional()
  serviceRadius?: number;

  @IsOptional()
  licenses?: any;

  @IsOptional()
  insurances?: any;

  @IsOptional()
  certifications?: any;
}

export class UpdateVendorDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  name?: string;

  // Blank means "no email" (stored as null); anything else must be an address.
  @ValidateIf((o) => o.email != null && String(o.email).trim() !== '')
  @IsEmail()
  email?: string | null;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsString()
  @IsOptional()
  contactName?: string;

  @IsString()
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  hourlyRate?: number | null;

  @IsInt()
  @Min(0)
  @IsOptional()
  slaResponseHours?: number | null;

  @IsInt()
  @Min(0)
  @IsOptional()
  slaResolutionHours?: number | null;

  @IsBoolean()
  @IsOptional()
  isLocationBased?: boolean;

  @IsBoolean()
  @IsOptional()
  isFavorite?: boolean;

  @IsBoolean()
  @IsOptional()
  isPreferred?: boolean;

  @IsString()
  @IsOptional()
  verificationStatus?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  specialties?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  services?: string[];

  @IsInt()
  @Min(0)
  @IsOptional()
  serviceRadius?: number;

  @IsOptional()
  licenses?: any;

  @IsOptional()
  insurances?: any;

  @IsOptional()
  certifications?: any;
}

export class SetVendorLocationsDto {
  @IsArray()
  @IsString({ each: true })
  locationIds: string[];
}

export class ContactVendorDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  message: string;
}
