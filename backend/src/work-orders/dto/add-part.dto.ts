import { IsNotEmpty, IsNumber, IsString, IsPositive } from 'class-validator';

export class AddWorkOrderPartDto {
  @IsString()
  @IsNotEmpty()
  partId: string;

  @IsNumber()
  @IsNotEmpty()
  @IsPositive()
  quantity: number;
}
