import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { ApiKeyService } from './api-key.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { Permission } from '../auth/permissions/permission.enum';
import { TenancyContext } from '../common/tenancy.context';
import { ModuleAccessGuard } from '../auth/guards/module-access.guard';
import { RequireModule } from '../auth/decorators/require-module.decorator';

@Controller('api-keys')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleAccessGuard)
@RequireModule('api_access')
export class ApiKeyController {
  constructor(
    private readonly apiKeyService: ApiKeyService,
    private readonly prisma: PrismaService,
  ) {}

  @RequirePermissions(Permission.MANAGE_SETTINGS) // company admins only
  @Get()
  async getKeys() {
    const orgId = TenancyContext.organizationId;
    return this.prisma.apiKey.findMany({
      where: { organizationId: orgId, deletedAt: null },
      select: {
        id: true,
        name: true,
        prefix: true,
        scopes: true,
        createdAt: true,
        lastUsedAt: true,
      },
    });
  }

  @RequirePermissions(Permission.MANAGE_SETTINGS) // company admins only
  @Post()
  async createKey(@Body() data: { name: string; scopes: string[] }) {
    const orgId = TenancyContext.organizationId || '';
    return this.apiKeyService.createKey(data.name, orgId, data.scopes);
  }

  @RequirePermissions(Permission.MANAGE_SETTINGS) // company admins only
  @Delete(':id')
  async revokeKey(@Param('id') id: string) {
    return this.prisma.apiKey.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
