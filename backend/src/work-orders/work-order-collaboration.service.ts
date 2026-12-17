import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenancyContext } from '../common/tenancy.context';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { AddWorkOrderCommentDto } from './dto/add-comment.dto';
import { randomUUID } from 'crypto';

@Injectable()
export class WorkOrderCollaborationService {
  constructor(
    private prisma: PrismaService,
    private gateway: NotificationsGateway,
  ) {}

  async addComment(workOrderId: string, dto: AddWorkOrderCommentDto) {
    const userOrgId = TenancyContext.userOrgId;
    const organizationId = TenancyContext.organizationId || '';

    // Vulnerability Fix: Verify work order belongs to the current tenant (IDOR)
    const wo = await this.prisma.workOrder.findFirst({
      where: { id: workOrderId, organizationId },
    });
    if (!wo)
      throw new NotFoundException('Work Order not found or access denied.');

    const comment = await this.prisma.workOrderComment.create({
      data: {
        organizationId: TenancyContext.organizationId || '',
        workOrderId,
        userId: userOrgId,
        text: dto.text,
      },
    });

    this.gateway.notifyWorkOrderComment(workOrderId, comment);
    return comment;
  }

  async addFile(workOrderId: string, file: Express.Multer.File) {
    const userOrgId = TenancyContext.userOrgId;
    const organizationId = TenancyContext.organizationId || '';

    // Vulnerability Fix: Verify work order belongs to the current tenant (IDOR)
    const wo = await this.prisma.workOrder.findFirst({
      where: { id: workOrderId, organizationId },
    });
    if (!wo)
      throw new NotFoundException('Work Order not found or access denied.');

    return this.prisma.workOrderFile.create({
      data: {
        workOrderId,
        filename: file.originalname,
        url: `/files/serve/${file.filename}`,
        mimeType: file.mimetype,
        size: file.size,
        uploadedById: userOrgId,
        organizationId,
      },
    });
  }

  async share(id: string) {
    const organizationId = TenancyContext.organizationId || '';
    const shareToken = randomUUID();

    return this.prisma.workOrder.update({
      where: { id, organizationId },
      data: {
        isShared: true,
        shareToken,
      },
    });
  }

  async unshare(id: string) {
    const organizationId = TenancyContext.organizationId || '';
    return this.prisma.workOrder.update({
      where: { id, organizationId },
      data: {
        isShared: false,
        shareToken: null,
      },
    });
  }

  async removeFile(workOrderId: string, fileId: string) {
    const organizationId = TenancyContext.organizationId || '';
    return this.prisma.workOrderFile.deleteMany({
      where: { id: fileId, workOrderId, organizationId },
    });
  }
}
