const fs = require('fs');
const file = 'c:/cmms-juric/cmms-app/backend/src/preventive-maintenance/preventive-maintenance.service.ts';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(
    /let userOrgId = TenancyContext\.tryGetUserOrgId\(\);\s*if \(\!userOrgId \|\| userOrgId === 'SYSTEM_API' \|\| userOrgId === 'SYSTEM'\) \{\s*const fallback = await this\.prisma\.userOrganization\.findFirst\(\{\s*where: \{ organizationId \}\s*\}\);\s*userOrgId = fallback\?\.id \|\| '';\s*\}\s*const organizationId = TenancyContext\.organizationId \|\| '';/,
    let userOrgId = TenancyContext.tryGetUserOrgId();
    const organizationId = TenancyContext.organizationId || '';
    if (!userOrgId || userOrgId === 'SYSTEM_API' || userOrgId === 'SYSTEM') {
        const fallback = await this.prisma.userOrganization.findFirst({
            where: { organizationId }
        });
        userOrgId = fallback?.id || '';
    }
);

fs.writeFileSync(file, content);
