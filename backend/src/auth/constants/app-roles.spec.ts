import {
  ADMIN_PERMISSIONS,
  NEW_APP_ROLES,
  isAdminMember,
  resolveMemberAccess,
  seesOnlyOwnRequests,
} from './app-roles';
import { AssignedWorkOrderGuard } from '../../work-orders/guards/assigned-work-order.guard';

const permissionsOf = (name: string) =>
  NEW_APP_ROLES.find((r) => r.name === name)!.permissions;

describe('app roles', () => {
  it('Management can view but not change anything', () => {
    const writes = permissionsOf('Management').filter(
      (p) => !/\.(read|read-all|view|access)$/.test(p),
    );
    expect(writes).toEqual([]);
  });

  it('only the Admin flag grants system setup', () => {
    for (const role of NEW_APP_ROLES) {
      expect(
        role.permissions.filter((p) => ADMIN_PERMISSIONS.includes(p)),
      ).toEqual([]);
    }
  });

  it('Store Lead issues parts without being able to change work orders', () => {
    expect(permissionsOf('Store Lead')).toContain('parts.issue');
    expect(permissionsOf('Store Lead')).not.toContain('work-orders.update');
  });

  it('limits Equipment Leads, but not Dept Leads, to their own requests', () => {
    expect(seesOnlyOwnRequests('Equipment Leads')).toBe(true);
    expect(seesOnlyOwnRequests('Requester')).toBe(true);
    expect(seesOnlyOwnRequests('Dept Leads')).toBe(false);
  });
});

describe('resolveMemberAccess', () => {
  const manager = ['pm.create', 'settings.manage', 'users.manage'];

  it('Maintenance Manager needs the Admin flag for system setup', () => {
    expect(
      resolveMemberAccess('Maintenance Manager', {}, manager).permissions,
    ).toEqual(['pm.create']);
    expect(
      resolveMemberAccess('Maintenance Manager', { isAdmin: true }, manager)
        .permissions,
    ).toEqual(expect.arrayContaining(['pm.create', ...ADMIN_PERMISSIONS]));
  });

  it('ignores the Admin flag on other roles', () => {
    expect(
      resolveMemberAccess('Technician', { isAdmin: true }, ['pm.read'])
        .permissions,
    ).toEqual(['pm.read']);
    expect(isAdminMember('Technician', true)).toBe(false);
    expect(isAdminMember('Maintenance Manager', false)).toBe(false);
    expect(isAdminMember('Owner', false)).toBe(true);
  });

  it('leaves Owner and older roles untouched', () => {
    const result = resolveMemberAccess('OWNER', {}, ['ALL', 'settings.manage']);
    expect(result.permissions).toEqual(['ALL', 'settings.manage']);
    expect(result.assignedOnly).toBe(false);
  });

  it('limits contractors and Equipment Leads to assigned work', () => {
    const perms = ['work-orders.read', 'work-orders.read-all'];
    const contractor = resolveMemberAccess(
      'Technician',
      { isExternal: true },
      perms,
    );
    expect(contractor).toMatchObject({
      assignedOnly: true,
      permissions: ['work-orders.read'],
    });
    expect(resolveMemberAccess('Equipment Leads', {}, perms).assignedOnly).toBe(
      true,
    );
    expect(resolveMemberAccess('Technician', {}, perms).assignedOnly).toBe(
      false,
    );
  });

  it('gives verifier classes to in-house technicians only', () => {
    const flags = { verifierClasses: ['HIGH'] };
    expect(
      resolveMemberAccess('Technician', flags, []).verifierClasses,
    ).toEqual(['HIGH']);
    expect(
      resolveMemberAccess('Technician', { ...flags, isExternal: true }, [])
        .verifierClasses,
    ).toEqual([]);
    expect(
      resolveMemberAccess('Dept Leads', flags, []).verifierClasses,
    ).toEqual([]);
  });
});

describe('AssignedWorkOrderGuard', () => {
  const run = (user: any, req: any, found: any = null) => {
    const prisma: any = {
      workOrder: { findFirst: jest.fn().mockResolvedValue(found) },
    };
    return new AssignedWorkOrderGuard(prisma).canActivate({
      switchToHttp: () => ({ getRequest: () => ({ user, ...req }) }),
    } as any);
  };
  const limited = {
    assignedOnly: true,
    userOrgId: 'uo1',
    organizationId: 'o1',
  };

  it('lets everyone else through', async () => {
    await expect(
      run({ assignedOnly: false }, { method: 'PATCH', params: { id: 'w1' } }),
    ).resolves.toBe(true);
  });
  it('allows assigned orders and hides others', async () => {
    const req = { method: 'PATCH', params: { id: 'w1' } };
    await expect(run(limited, req, { id: 'w1' })).resolves.toBe(true);
    await expect(run(limited, req)).rejects.toThrow('not found');
  });
  it('blocks bulk routes but not the list', async () => {
    await expect(run(limited, { method: 'POST', params: {} })).rejects.toThrow(
      'assigned to you',
    );
    await expect(run(limited, { method: 'GET', params: {} })).resolves.toBe(
      true,
    );
  });
});

describe('resolveMemberAccess for owners', () => {
  it('gives an Owner full access even before their role has permission rows', () => {
    expect(resolveMemberAccess('OWNER', {}, []).permissions).toContain('ALL');
    expect(resolveMemberAccess('Administrator', {}, []).permissions).toContain(
      'ALL',
    );
  });

  it('gives full access to flagged admins only, not to other roles', () => {
    expect(
      resolveMemberAccess('Maintenance Manager', { isAdmin: true }, [])
        .permissions,
    ).toContain('ALL');
    expect(
      resolveMemberAccess('Maintenance Manager', {}, ['ALL']).permissions,
    ).not.toContain('ALL');
    expect(resolveMemberAccess('Technician', {}, []).permissions).not.toContain(
      'ALL',
    );
  });
});
