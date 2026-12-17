import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDocumentDto } from './dto/create-document.dto';

@Injectable()
export class DocumentsService {
  constructor(private prisma: PrismaService) {}

  async create(organizationId: string, userId: string, dto: CreateDocumentDto) {
    // uploadedById in Document schema references UserOrganization.id
    let uploadedById = userId;
    const member = await this.prisma.userOrganization.findFirst({
      where: {
        OR: [
          { id: userId },
          { userId: userId, organizationId: organizationId },
        ],
      },
    });
    if (member) {
      uploadedById = member.id;
    }

    return this.prisma.document.create({
      data: {
        filename: dto.filename,
        url: dto.url,
        mimeType: dto.mimeType,
        size: dto.size,
        tags: dto.tags || [],
        organizationId,
        uploadedById,
      },
      include: {
        uploadedBy: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                name: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });
  }

  async findAll(organizationId: string) {
    return this.prisma.document.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        uploadedBy: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                name: true,
                avatarUrl: true,
              },
            },
          },
        },
      },
    });
  }

  async remove(id: string, organizationId: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id, organizationId },
    });

    if (!doc) {
      throw new NotFoundException('Document not found');
    }

    return this.prisma.document.delete({
      where: { id },
    });
  }

  async bulkRemove(ids: string[], organizationId: string) {
    const result = await this.prisma.document.deleteMany({
      where: {
        id: { in: ids },
        ...(organizationId ? { organizationId } : {}),
      },
    });

    return { count: result.count, message: `${result.count} documents deleted successfully` };
  }
}
