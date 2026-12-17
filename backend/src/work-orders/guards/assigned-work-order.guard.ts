import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Contractors ("Technician + External") and Equipment Leads may only open or change work orders
 * assigned to them or to one of their teams. Everyone else passes through.
 */
@Injectable()
export class AssignedWorkOrderGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user?.assignedOnly) return true;

    const id = req.params?.id;
    if (!id) {
      // The list is scoped in the service; bulk and link routes are not per-order.
      if (req.method === 'GET') return true;
      throw new ForbiddenException(
        'You can only work on orders assigned to you or your team.',
      );
    }

    const assigned = await this.prisma.workOrder.findFirst({
      where: {
        id,
        organizationId: user.organizationId,
        OR: [
          { assignedToId: user.userOrgId },
          { technicians: { some: { userId: user.userOrgId } } },
          { assignedTeam: { users: { some: { userOrgId: user.userOrgId } } } },
        ],
      },
      select: { id: true },
    });
    if (!assigned) {
      throw new NotFoundException(`Work Order with ID ${id} not found`);
    }
    return true;
  }
}
