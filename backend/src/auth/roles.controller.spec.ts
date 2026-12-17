import { RolesController } from './roles.controller';
import { TenancyContext } from '../common/tenancy.context';
import { differsFromDefault, getDefaultPermissions } from './constants/role-defaults';
import { APP_ROLE_NAMES } from './constants/app-roles';

const ORG = 'org-1';
const store = {
  organizationId: ORG,
  userId: 'u1',
  userOrgId: 'uo1',
  role: 'MAINTENANCE MANAGER',
  teamIds: [],
  locationIds: [],
  permissions: ['ALL'],
};

/** A small in-memory stand-in for the Prisma calls the controller makes. */
function makePrisma(roles: any[]) {
  const allKeys = new Set([
    ...roles.flatMap((r) => r.permissions.map((p: any) => p.key)),
    ...APP_ROLE_NAMES.flatMap((n) => getDefaultPermissions(n) || []),
    'settings.manage',
    'users.manage',
  ]);
  const permission = (key: string) => ({ id: `id-${key}`, key });
  return {
    role: {
      findFirst: jest.fn(async ({ where }: any) =>
        roles.find(
          (r) =>
            r.organizationId === where.organizationId &&
            (where.id === undefined ||
              (typeof where.id === 'string' ? r.id === where.id : r.id !== where.id.not)) &&
            (where.name === undefined || r.name.toLowerCase() === where.name.equals.toLowerCase()),
        ) ?? null,
      ),
      findMany: jest.fn(async () => roles),
      update: jest.fn(async ({ where, data }: any) => {
        const r = roles.find((x) => x.id === where.id);
        if (data.permissions?.set) r.permissions = data.permissions.set.map((p: any) => permission(p.key));
        if (data.name) r.name = data.name;
        if (data.isCustomized !== undefined) r.isCustomized = data.isCustomized;
        return r;
      }),
      create: jest.fn(async ({ data }: any) => {
        const r = { id: 'new', ...data, permissions: data.permissions.connect.map((p: any) => permission(p.key)), _count: { userOrganizations: 0 } };
        roles.push(r);
        return r;
      }),
      delete: jest.fn(async () => ({})),
    },
    permission: {
      findMany: jest.fn(async ({ where }: any) => {
        const keys: string[] = where.OR[0].key.in;
        return keys.filter((k) => allKeys.has(k)).map(permission);
      }),
      createMany: jest.fn(async () => ({})),
    },
    invitation: { count: jest.fn(async () => 0) },
    approvalStep: { count: jest.fn(async () => 0) },
    auditLog: { create: jest.fn(async () => ({})) },
  };
}

const role = (id: string, name: string, keys: string[], extra: any = {}) => ({
  id,
  name,
  organizationId: ORG,
  isSystem: true,
  permissions: keys.map((key) => ({ id: `id-${key}`, key })),
  _count: { userOrganizations: 0 },
  ...extra,
});

const run = <T>(fn: () => Promise<T>) => TenancyContext.runAsync(store as any, fn);

describe('role defaults', () => {
  it('has a default for each of the seven app roles', () => {
    for (const name of APP_ROLE_NAMES) expect(getDefaultPermissions(name)?.length).toBeGreaterThan(0);
    expect(getDefaultPermissions('My custom role')).toBeNull();
  });

  it('spots a role that differs from its default', () => {
    const d = getDefaultPermissions('Store Lead')!;
    expect(differsFromDefault('Store Lead', [...d].reverse())).toBe(false);
    expect(differsFromDefault('Store Lead', d.slice(1))).toBe(true);
    expect(differsFromDefault('Store Lead', [...d, 'pm.read'])).toBe(true);
  });
});

describe('RolesController', () => {
  it('lets an admin change a built-in role and marks it Customized', async () => {
    const defaults = getDefaultPermissions('Store Lead')!;
    const roles = [role('r1', 'Store Lead', defaults)];
    const ctrl = new RolesController(makePrisma(roles) as any);
    const res = await run(() => ctrl.update('r1', { permissionKeys: [...defaults, 'pm.read'] }));
    expect(res.isCustomized).toBe(true);
    expect(res.permissions.map((p: any) => p.key)).toContain('pm.read');
  });

  it('resets a built-in role to its default', async () => {
    const roles = [role('r1', 'Dept Leads', ['dashboard.access'], { isCustomized: true })];
    const ctrl = new RolesController(makePrisma(roles) as any);
    const res = await run(() => ctrl.resetToDefault('r1'));
    expect(res.permissions.map((p: any) => p.key).sort()).toEqual(getDefaultPermissions('Dept Leads'));
    expect(res.isCustomized).toBe(false);
  });

  it('keeps system setup permissions out of role edits', async () => {
    const mm = getDefaultPermissions('Maintenance Manager')!;
    const roles = [role('mm', 'Maintenance Manager', mm), role('lead', 'Maintenance Leads', ['dashboard.access'])];
    const ctrl = new RolesController(makePrisma(roles) as any);
    // Removing users.manage from the manager does not take it away from admins...
    const a = await run(() => ctrl.update('mm', { permissionKeys: mm.filter((k) => k !== 'users.manage') }));
    expect(a.permissions.map((p: any) => p.key)).toContain('users.manage');
    // ...and adding settings.manage to Maintenance Leads does not grant it.
    const b = await run(() => ctrl.update('lead', { permissionKeys: ['dashboard.access', 'settings.manage'] }));
    expect(b.permissions.map((p: any) => p.key)).toEqual(['dashboard.access']);
  });

  it('does not rename or delete built-in roles', async () => {
    const roles = [role('r1', 'Technician', ['dashboard.access'])];
    const ctrl = new RolesController(makePrisma(roles) as any);
    await expect(run(() => ctrl.update('r1', { name: 'Fitter' }))).rejects.toThrow('cannot be renamed');
    await expect(run(() => ctrl.remove('r1'))).rejects.toThrow('cannot be deleted');
  });

  it('refuses to delete a custom role that people still have', async () => {
    const roles = [role('c1', 'Night Shift', [], { isSystem: false, _count: { userOrganizations: 3 } })];
    const ctrl = new RolesController(makePrisma(roles) as any);
    await expect(run(() => ctrl.remove('c1'))).rejects.toThrow('3 people still have');
  });

  it('only sees roles of the signed-in organization', async () => {
    const roles = [role('other', 'Night Shift', [], { organizationId: 'org-2', isSystem: false })];
    const ctrl = new RolesController(makePrisma(roles) as any);
    await expect(run(() => ctrl.update('other', { description: 'x' }))).rejects.toThrow('Role not found');
    await expect(run(() => ctrl.remove('other'))).rejects.toThrow('Role not found');
  });

  it('rejects unknown permissions and built-in names for new roles', async () => {
    const ctrl = new RolesController(makePrisma([]) as any);
    await expect(run(() => ctrl.create({ name: 'Night Shift', permissionKeys: ['nope.read'] }))).rejects.toThrow('Unknown permission');
    await expect(run(() => ctrl.create({ name: 'technician' }))).rejects.toThrow('built-in role name');
  });
});
