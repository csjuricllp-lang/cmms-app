import { WorkOrderStatus } from '@prisma/client';

export enum AppEvents {
  ASSET_UPDATED = 'asset.updated',
  ASSET_DOWN = 'asset.down',
  ASSET_OPERATIONAL = 'asset.operational',
  METER_READING_LOGGED = 'meter.reading.logged',
  WORKORDER_CREATED = 'workorder.created',
  WORKORDER_STATUS_UPDATED = 'workorder.status.updated',
  WORKORDER_COMPLETED = 'workorder.completed',
  WORKORDER_DEFERRED = 'workorder.deferred',
  WORKORDER_RESUMED = 'workorder.resumed',
  REQUEST_STAGE_CHANGED = 'request.stage.changed',
}

export interface RequestStageChangedPayload {
  organizationId: string;
  requestId: string;
  workOrderId: string | null;
  fromStage: string;
  toStage: string;
  reason?: string | null;
  /** New expected finish date for the job card, when the planner gave one. */
  expectedDate?: string | null;
  userOrgId?: string | null;
}

export interface AssetUpdatedPayload {
  id: string;
  userId: string;
  organizationId: string;
  data: any;
}

export interface AssetDownPayload {
  id: string;
  name: string;
  status: string;
  organizationId: string;
}

export interface AssetOperationalPayload {
  id: string;
  name: string;
  organizationId: string;
  fromStatus: string;
  deferredDays: number;
  reason?: string;
}

export interface MeterReadingLoggedPayload {
  assetId: string;
  meterId: string;
  value: number;
  organizationId: string;
}

export interface WorkOrderCreatedPayload {
  id: string;
  userId?: string | null;
  organizationId: string;
  title: string;
  workOrderNo: number;
  assignedToId?: string | null;
}

export interface WorkOrderStatusUpdatedPayload {
  id: string;
  fromStatus: WorkOrderStatus;
  toStatus: WorkOrderStatus;
  userId: string;
  organizationId: string;
}

export interface WorkOrderCompletedPayload {
  id: string;
  userId: string;
  organizationId: string;
  completedAt: Date;
}
