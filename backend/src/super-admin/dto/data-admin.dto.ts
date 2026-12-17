import { IsBoolean, IsString, IsOptional } from 'class-validator';

export class GarbageCollectDto {
  @IsBoolean()
  @IsOptional()
  dryRun?: boolean;

  @IsString()
  @IsOptional()
  targetOrgId?: string;
}
