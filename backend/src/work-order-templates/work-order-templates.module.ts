import { Module } from '@nestjs/common';
import { WorkOrderTemplatesService } from './work-order-templates.service';
import { WorkOrderTemplatesController } from './work-order-templates.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [WorkOrderTemplatesController],
  providers: [WorkOrderTemplatesService],
  exports: [WorkOrderTemplatesService],
})
export class WorkOrderTemplatesModule {}
