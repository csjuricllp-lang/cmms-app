import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  Min,
  Max,
  MinLength,
} from 'class-validator';

export class GrantUsageExceptionDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(10, { message: 'Reason must be at least 10 characters' })
  reason: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5000)
  maxUsers?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100000)
  maxAssets?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100000)
  maxWorkOrders?: number;

  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(1000000)
  maxStorageMB?: number;
}
