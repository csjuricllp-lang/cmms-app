import { IsNotEmpty, IsString, IsUUID, IsIn } from 'class-validator';

export class AddLinkDto {
  @IsUUID()
  @IsNotEmpty()
  targetId: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['RELATED', 'BLOCKS', 'BLOCKED_BY'])
  type: string;
}
