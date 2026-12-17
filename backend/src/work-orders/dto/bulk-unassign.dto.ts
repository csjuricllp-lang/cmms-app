import { IsArray, IsUUID, ArrayMaxSize, ArrayUnique } from 'class-validator';

export class BulkUnassignDto {
  @IsArray()
  @ArrayMaxSize(500, {
    message: 'Cannot unassign more than 500 work orders at once.',
  })
  @ArrayUnique({ message: 'Duplicate Work Order IDs are not allowed.' })
  @IsUUID('4', { each: true })
  workOrderIds: string[];
}
