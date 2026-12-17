const fs = require('fs');
let file = 'c:/cmms-juric/cmms-app/backend/src/preventive-maintenance/preventive-maintenance.service.ts';
let content = fs.readFileSync(file, 'utf8');

// 1. Update create() include
content = content.replace(
  /plannedParts: true,\s*plannedTasks: true,\s*inactivePeriods: true,/g,
  'plannedParts: { include: { part: true } },\n          plannedTasks: true,\n          inactivePeriods: true,'
);

// 2. Update processDueSchedules() include
content = content.replace(
  /plannedParts: true,\s*plannedTasks: true,\s*additionalWorkers: true,/g,
  'plannedParts: { include: { part: true } },\n          plannedTasks: true,\n          additionalWorkers: true,'
);

// 3. Update addAttachment userOrgId
content = content.replace(
  'const userOrgId = TenancyContext.userOrgId;',
  let userOrgId = TenancyContext.tryGetUserOrgId();
    if (!userOrgId || userOrgId === 'SYSTEM_API' || userOrgId === 'SYSTEM') {
        const fallback = await this.prisma.userOrganization.findFirst({
            where: { organizationId }
        });
        userOrgId = fallback?.id || '';
    }
);

// 4. Update generateWorkOrder parts mapping
content = content.replace(
  /plannedParts: schedule\.plannedParts\?\.length[\s\S]*?: undefined,/g,
  partsUsed: schedule.plannedParts?.length
          ? {
              create: schedule.plannedParts.map((p: any) => ({
                partId: p.partId,
                quantity: p.quantity,
                unitCost: p.part?.cost || 0,
                totalCost: Number(p.quantity || 0) * Number(p.part?.cost || 0),
                organizationId: schedule.organizationId,
              })),
            }
          : undefined,
);

fs.writeFileSync(file, content);
