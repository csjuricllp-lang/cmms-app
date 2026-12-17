export interface AssetSegment {
    id: string;
    code: string;
    name: string;
    fullName: string;
    description: string;
    badgeColor: string;
    isCustom?: boolean;
}

export const SEGMENT_COLOR_PRESETS = [
    { id: 'indigo', label: 'Indigo', badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800', dotColor: 'bg-indigo-500' },
    { id: 'sky', label: 'Sky Blue', badgeColor: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800', dotColor: 'bg-sky-500' },
    { id: 'emerald', label: 'Emerald', badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800', dotColor: 'bg-emerald-500' },
    { id: 'purple', label: 'Purple', badgeColor: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800', dotColor: 'bg-purple-500' },
    { id: 'amber', label: 'Amber', badgeColor: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800', dotColor: 'bg-amber-500' },
    { id: 'rose', label: 'Rose', badgeColor: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800', dotColor: 'bg-rose-500' },
    { id: 'cyan', label: 'Cyan', badgeColor: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800', dotColor: 'bg-cyan-500' },
    { id: 'teal', label: 'Teal', badgeColor: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800', dotColor: 'bg-teal-500' },
];

export const ASSET_SEGMENTS: AssetSegment[] = [
    {
        id: 'S1',
        code: 'S1',
        name: 'Advanced / Automated Production Machines',
        fullName: 'S1: Advanced / Automated Production Machines',
        description: 'CNC machines, robotic automation, advanced production cells, PLC lines',
        badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800'
    },
    {
        id: 'S2',
        code: 'S2',
        name: 'Conventional Production Machines',
        fullName: 'S2: Conventional Production Machines',
        description: 'Moulding machines, lathes, milling machines, stamping presses, conventional shop machines',
        badgeColor: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
    },
    {
        id: 'S3',
        code: 'S3',
        name: 'Simple Machines & Shop-floor Equipment',
        fullName: 'S3: Simple Machines & Shop-floor Equipment',
        description: 'Drill presses, bench grinders, manual cutters, assembly fixtures, workbenches',
        badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
    },
    {
        id: 'S4',
        code: 'S4',
        name: 'Testing, Measuring & Precision Instruments',
        fullName: 'S4: Testing, Measuring & Precision Instruments',
        description: 'CMM machines, optical comparators, calibration gauges, hardness testers, lab instruments',
        badgeColor: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800'
    },
    {
        id: 'S5',
        code: 'S5',
        name: 'Utilities & Infrastructure',
        fullName: 'S5: Utilities & Infrastructure',
        description: 'Air compressors, chillers, boilers, substations, transformers, cooling towers, HVAC',
        badgeColor: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
    },
    {
        id: 'S6',
        code: 'S6',
        name: 'Material Handling, Lifting & Safety Systems',
        fullName: 'S6: Material Handling, Lifting & Safety Systems',
        description: 'Forklifts, overhead cranes, hoists, conveyor systems, dock levelers, fire safety systems',
        badgeColor: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
    }
];

export const getAssetSegmentMeta = (
    segmentOrCategory?: string | null,
    customSegments?: AssetSegment[]
): AssetSegment | undefined => {
    if (!segmentOrCategory) return undefined;
    const clean = segmentOrCategory.trim().toUpperCase();
    const all = [...ASSET_SEGMENTS, ...(customSegments || [])];
    return all.find(s => 
        clean === s.code.toUpperCase() || 
        clean.startsWith(s.code.toUpperCase() + ':') || 
        clean.startsWith(s.code.toUpperCase() + ' -') ||
        clean === s.name.toUpperCase() ||
        clean === s.fullName.toUpperCase()
    );
};
