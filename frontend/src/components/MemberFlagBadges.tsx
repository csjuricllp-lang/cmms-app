import type { ReactNode } from 'react';
import { CRITICALITY_CLASSES } from '../constants/roles';

interface MemberFlagBadgesProps {
    member: { isAdmin?: boolean; isExternal?: boolean; verifierClasses?: string[] };
}

const Badge = ({ title, className, children }: { title: string; className: string; children: ReactNode }) => (
    <span title={title} className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wide ${className}`}>
        {children}
    </span>
);

/** Admin, Verifier and External flags. Renders nothing when a member has none. */
export const MemberFlagBadges = ({ member }: MemberFlagBadgesProps) => {
    const classes = CRITICALITY_CLASSES
        .filter(c => member.verifierClasses?.includes(c.value))
        .map(c => c.label);
    if (!member.isAdmin && !member.isExternal && classes.length === 0) return null;

    return (
        <span className="inline-flex flex-wrap gap-1">
            {member.isAdmin && (
                <Badge title="Can do system setup: settings, users and roles" className="border-indigo-200 bg-indigo-50 text-indigo-700">Admin</Badge>
            )}
            {classes.length > 0 && (
                <Badge title={`May verify completed work on ${classes.join(', ')} assets`} className="border-emerald-200 bg-emerald-50 text-emerald-700">Verifier</Badge>
            )}
            {member.isExternal && (
                <Badge title="Contractor: sees only work orders assigned to them or their team" className="border-dashed border-amber-400 bg-amber-50 text-amber-700">External</Badge>
            )}
        </span>
    );
};
