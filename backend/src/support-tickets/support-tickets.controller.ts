import { Body, Controller, Get, Param, Post, Request } from '@nestjs/common';
import { AllowAnyRole } from '../auth/decorators/allow-any-role.decorator';
import { SupportTicketsService } from './support-tickets.service';
import {
  CreateSupportTicketDto,
  ReplySupportTicketDto,
} from './support-tickets.dto';

@AllowAnyRole()
@Controller('support-tickets')
export class SupportTicketsController {
  constructor(private readonly service: SupportTicketsService) {}

  @Get()
  list(@Request() req: any) {
    return this.service.list(req.user);
  }

  @Get(':id')
  get(@Request() req: any, @Param('id') id: string) {
    return this.service.get(req.user, id);
  }

  @Post()
  create(@Request() req: any, @Body() dto: CreateSupportTicketDto) {
    return this.service.create(req.user, dto);
  }

  @Post(':id/reply')
  reply(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ReplySupportTicketDto,
  ) {
    return this.service.reply(req.user, id, dto.content);
  }
}
