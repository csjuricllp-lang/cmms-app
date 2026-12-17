import {
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsString,
  ValidateNested,
  IsPositive,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PartEntryDto {
  @IsString()
  @IsNotEmpty()
  partId: string;

  @IsNumber()
  @IsNotEmpty()
  @IsPositive()
  @Max(10000)
  quantity: number;
}

export class AddWorkOrderPartsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PartEntryDto)
  parts: PartEntryDto[];
}
