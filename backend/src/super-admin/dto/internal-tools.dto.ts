import { IsString, IsNotEmpty, IsNumber, IsEnum } from 'class-validator';

export class SeedDataDto {
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @IsNumber()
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
