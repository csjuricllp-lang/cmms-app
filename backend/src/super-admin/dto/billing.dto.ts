import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';

export class IssueCreditDto {
  @IsNumber()
  @Min(1)
  @Max(10000) // Safeguard against massive arbitrary credits
  amount: number;

  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class GenerateInvoiceDto {
  @IsNumber()
  @Min(1)
  amount: number;

  @IsString()
  @IsNotEmpty()
  description: string;
}
