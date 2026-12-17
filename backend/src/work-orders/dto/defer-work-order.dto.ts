import { IsIn } from 'class-validator';
import {
  IsString,
  IsNotEmpty,
  IsDateString,
  IsOptional,
} from 'class-validator';

export class DeferWorkOrderDto {
  @IsString()
  @IsNotEmpty()
  onHoldReason: string;

  @IsDateString()
  @IsNotEmpty()
  deferredUntilDate: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  deferredRiskLevel: string;

  @IsString()
  @IsOptional()
  deferredComments?: string;
}
