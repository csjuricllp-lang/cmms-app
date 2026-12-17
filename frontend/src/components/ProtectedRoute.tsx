import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useUserRole } from '../hooks/useUserRole';
import { toast } from 'react-hot-toast';

interface ProtectedRouteProps {
    children: React.ReactNode;
    requiredPermission?: string;
    requiredRole?: string | string[];
    allowedRoles?: string[];
    requiredModule?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ 
    children, 
    requiredPermission,
    requiredRole,
    allowedRoles,
    requiredModule,
}) => {
    const { role, hasPermission } = useUserRole();
    const location = useLocation();

    // Not logged in? Redirect to login.
    const token = localStorage.getItem('token');
    if (!token) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    const rolesList = allowedRoles || (Array.isArray(requiredRole) ? requiredRole : requiredRole ? [requiredRole] : undefined);

    if (rolesList && rolesList.length > 0) {
        const normalizedUserRole = (role || '').toUpperCase();
        const hasRoleMatch = rolesList.some((r) => r.toUpperCase() === normalizedUserRole);
        if (!hasRoleMatch) {
            toast.error('Access Denied: Insufficient Role');
            return <Navigate to="/" replace />;
        }
    }

    if (requiredPermission && !hasPermission(requiredPermission)) {
        toast.error('Access Denied: Missing Permission');
        return <Navigate to="/" replace />;
    }

    if (requiredModule) {
        let modules: string[] | null = null;
        try {
            const orgStr = localStorage.getItem('organization');
            if (orgStr && orgStr !== 'undefined') {
                const org = JSON.parse(orgStr);
                if (Array.isArray(org.modules)) {
                    modules = org.modules;
                }
            }
        } catch (_) {}

        if (modules && modules.length > 0 && !modules.includes(requiredModule)) {
            toast.error(`The "${requiredModule}" module is not enabled for your organization.`);
            return <Navigate to="/dashboard" replace />;
        }
    }

    return <>{children}</>;
};
