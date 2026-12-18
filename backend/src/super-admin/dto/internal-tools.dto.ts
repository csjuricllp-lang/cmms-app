import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsEnum,
  IsInt,
  Min,
  Max,
} from 'class-validator';

export class SeedDataDto {
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @IsInt()
  @Min(1)
  @Max(500)
  count: number;

  @IsString()
  @IsNotEmpty()
  type: string;
}

export class ClearCacheDto {
  @IsString()
  @IsNotEmpty()
  target: string;
}
