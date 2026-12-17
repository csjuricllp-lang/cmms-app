import { TenancyContext } from '../common/tenancy.context';
import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { NotificationsService } from './notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim())
  : ['http://localhost:5173', 'http://localhost:5178', 'http://127.0.0.1:5173'];

@WebSocketGateway({
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
})
@Injectable()
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationsService: NotificationsService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token;
      this.logger.debug(
        `Socket connection attempt with token: ${token ? 'PROVIDED' : 'MISSING'}`,
      );

      if (!token) {
        this.logger.warn(
          `Connection rejected: No token provided for client ${client.id}`,
        );
        client.disconnect();
        return;
      }

      const payload = await this.jwtService.verifyAsync(token);

      const targetUserId = payload.userOrgId || payload.sub || payload.userId;
      const orgId = payload.organizationId;

      // Attach user to socket data
      client.data.user = {
        userId: targetUserId,
        globalUserId: payload.sub,
        email: payload.email,
        organizationId: orgId,
        permissions: payload.permissions || [],
      };

      // Automatically join the verified tenant room and private user rooms
      if (orgId) {
        client.join(`org_${orgId}`);
      }
      if (payload.userOrgId) {
        client.join(`user_${payload.userOrgId}`);
      }
      if (payload.sub) {
        client.join(`user_${payload.sub}`);
      }
      if (payload.userId) {
        client.join(`user_${payload.userId}`);
      }
      if (targetUserId) {
        client.join(`user_${targetUserId}`);
      }

      this.logger.log(
        `Antigravity Secure WebSocket: Operational for user ${payload.email} in org ${orgId}`,
      );
    } catch (e) {
      this.logger.error(
        `Connection failed: Invalid token for client ${client.id}`,
      );
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  // Allow clients to join a specific Work Order room with strict tenant verification
  @SubscribeMessage('join_work_order')
  async handleJoinWorkOrder(client: Socket, payload: { workOrderId: string }) {
    const user = client.data.user;
    if (!user?.organizationId || !payload?.workOrderId) return;

    // Verify ownership before joining room (prevents cross-tenant IDOR)
    const wo = await this.prisma.workOrder.findFirst({
      where: { id: payload.workOrderId, organizationId: user.organizationId },
      select: { id: true },
    });

    if (!wo) {
      this.logger.warn(
        `Unauthorized join_work_order attempt: user ${user.userId} tried to join non-tenant work order ${payload.workOrderId}`,
      );
      return;
    }

    client.join(`workOrder_${payload.workOrderId}`);
    this.logger.debug(
      `Client ${client.id} joined room workOrder_${payload.workOrderId}`,
    );
  }

  @SubscribeMessage('leave_work_order')
  handleLeaveWorkOrder(client: Socket, payload: { workOrderId: string }) {
    client.leave(`workOrder_${payload.workOrderId}`);
  }

  // Allow clients to join their user-specific room (restricted to authenticated identity)
  @SubscribeMessage('join_user')
  handleJoinUser(client: Socket, payload?: { userId?: string }) {
    const user = client.data.user;
    if (!user?.userId) return;

    // Disallow arbitrary room hijacking: client can only join their own verified userId rooms
    client.join(`user_${user.userId}`);
    if (user.globalUserId) {
      client.join(`user_${user.globalUserId}`);
    }
  }

  // Reconciliation for offline clients
  @SubscribeMessage('reconcile_missed')
  async handleReconcile(
    client: Socket,
    payload: { lastSyncTimestamp: string },
  ) {
    const user = client.data.user;
    if (!user) return;

    try {
      await TenancyContext.runAsync(
        {
          organizationId: user.organizationId,
          userId: user.userId,
          userOrgId: user.userOrgId || user.userId,
          role: user.role || 'USER',
          teamIds: [],
          locationIds: [],
          permissions: user.permissions || [],
        },
        async () => {
          const since = new Date(payload.lastSyncTimestamp);
          const missed = await this.notificationsService.findAllForUser(
            user.userId,
            user.organizationId,
            since,
          );

          if (missed.length > 0) {
            client.emit('reconciled_notifications', missed);
            this.logger.log(
              `Reconciled ${missed.length} missed notifications for user ${user.email}`,
            );
          }
        },
      );
    } catch (e) {
      this.logger.error(`Reconciliation failed: ${e.message}`);
    }
  }

  // --- Emitters ---

  notifyWorkOrderComment(workOrderId: string, comment: any) {
    this.server.to(`workOrder_${workOrderId}`).emit('new_comment', comment);
  }

  notifyWorkOrderAssignment(userId: string, workOrder: any) {
    this.server.to(`user_${userId}`).emit('work_order_assigned', workOrder);
  }

  notifyOverdueAlert(userId: string, workOrder: any) {
    this.server.to(`user_${userId}`).emit('work_order_overdue', workOrder);
  }

  notifyAssetDown(orgIdOrAsset: any, maybeAsset?: any) {
    const organizationId =
      typeof orgIdOrAsset === 'string'
        ? orgIdOrAsset
        : orgIdOrAsset?.organizationId;
    const asset = maybeAsset || orgIdOrAsset;

    if (organizationId) {
      this.server.to(`org_${organizationId}`).emit('asset_down', asset);
    } else {
      this.logger.warn(
        'notifyAssetDown called without organizationId; broadcast suppressed to prevent cross-tenant leak',
      );
    }
  }

  notifyCriticalBreakdown(orgIdOrWO: any, maybeWO?: any) {
    const organizationId =
      typeof orgIdOrWO === 'string' ? orgIdOrWO : orgIdOrWO?.organizationId;
    const workOrder = maybeWO || orgIdOrWO;

    if (organizationId) {
      this.server.to(`org_${organizationId}`).emit('critical_breakdown', workOrder);
    } else {
      this.logger.warn(
        'notifyCriticalBreakdown called without organizationId; broadcast suppressed to prevent cross-tenant leak',
      );
    }
  }

  notifyNotification(userId: string, notification: any) {
    this.server.to(`user_${userId}`).emit('notification_created', notification);
  }
}
