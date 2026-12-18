import { AsyncLocalStorage } from 'async_hooks';
import { Injectable, Scope } from '@nestjs/common';

export interface TenancyStore {
  organizationId: string;
  userId: string;
  userOrgId: string;
  role: string;
  roleName?: string;
  teamIds: string[];
  locationIds: string[]; // Assigned sites for LBAC
  permissions: string[];
  assignedOnly?: boolean; // Contractors and operators: assigned work orders only
  verifierClasses?: string[]; // Asset criticalities this technician may verify
  /** Control Center request by a platform admin: reads across all companies. */
  platformScope?: boolean;
}

@Injectable({ scope: Scope.DEFAULT })
export class TenancyContext {
  private static readonly storage = new AsyncLocalStorage<TenancyStore>();

  static run<T>(store: TenancyStore, callback: () => T): T {
    return this.storage.run(store, callback);
  }

  static runAsync<T>(
    store: TenancyStore,
    callback: () => Promise<T>,
  ): Promise<T> {
    return this.storage.run(store, callback);
  }

  static get organizationId(): string {
    const id = this.storage.getStore()?.organizationId;
    if (!id)
      throw new Error(
        'TenancyContext: no organizationId in scope — request escaped AsyncLocalStorage context',
      );
    return id;
  }

  /** Runs fn with no tenancy context at all, the way scheduled jobs run. */
  static runOutside<T>(fn: () => T): T {
    return this.storage.exit(fn);
  }

  static get isPlatformScope(): boolean {
    return this.storage.getStore()?.platformScope === true;
  }

  /** Safe getter — returns null instead of throwing when no context is in scope */
  static tryGetOrganizationId(): string | null {
    return this.storage.getStore()?.organizationId ?? null;
  }

  /** Safe getter — returns null instead of throwing when no context is in scope */
  static tryGetUserId(): string | null {
    return this.storage.getStore()?.userId ?? null;
  }

  /** Safe getter — returns null instead of throwing when no context is in scope */
  static tryGetUserOrgId(): string | null {
    return this.storage.getStore()?.userOrgId ?? null;
  }

  static get userId(): string {
    const id = this.storage.getStore()?.userId;
    if (!id) throw new Error('TenancyContext: no userId in scope');
    return id;
  }

  static get userOrgId(): string {
    const id = this.storage.getStore()?.userOrgId;
    if (!id) throw new Error('TenancyContext: no userOrgId in scope');
    return id;
  }

  static get role(): string {
    return this.storage.getStore()?.role || '';
  }

  static get roleName(): string {
    return this.storage.getStore()?.roleName || '';
  }

  static get teamIds(): string[] {
    return this.storage.getStore()?.teamIds || [];
  }

  static get locationIds(): string[] {
    return this.storage.getStore()?.locationIds || [];
  }

  static get permissions(): string[] {
    return this.storage.getStore()?.permissions || [];
  }

  static get assignedOnly(): boolean {
    return this.storage.getStore()?.assignedOnly ?? false;
  }

  static get verifierClasses(): string[] {
    return this.storage.getStore()?.verifierClasses || [];
  }

  static hasPermission(permission: string): boolean {
    const perms = this.permissions;
    return perms.includes('ALL') || perms.includes(permission);
  }
}
