import {
  IsString,
  IsNotEmpty,
  IsDateString,
  IsOptional,
} from 'class-validator';

export class TrialApproveDto {
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class TrialExtendDto {
  @IsDateString()
  newEndDate: string;

  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class CancelSubscriptionDto {
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class AdjustRenewalDto {
  @IsDateString()
  newDate: string;
}
