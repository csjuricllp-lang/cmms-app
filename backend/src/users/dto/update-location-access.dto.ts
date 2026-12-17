import { IsArray, IsString } from 'class-validator';

export class UpdateLocationAccessDto {
  @IsArray()
  @IsString({ each: true })
  locationIds: string[];
}
