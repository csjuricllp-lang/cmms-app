/**
 * Whether a module is switched on for the signed-in company.
 * Same rule as ProtectedRoute and the sidebar: an empty or missing module
 * list means every module is on.
 */
export const isModuleEnabled = (moduleId: string): boolean => {
    try {
        const orgStr = localStorage.getItem('organization');
        if (!orgStr || orgStr === 'undefined') return true;
        const modules = JSON.parse(orgStr)?.modules;
        if (!Array.isArray(modules) || modules.length === 0) return true;
        return modules.includes(moduleId);
    } catch {
        return true;
    }
};
