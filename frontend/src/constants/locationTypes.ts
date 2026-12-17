/** Location types from the top of the tree to the bottom. Mirrors backend location-rules.ts. */
export const LOCATION_TYPES = [
    { value: 'SITE', label: 'Site' },
    { value: 'BUILDING', label: 'Building' },
    { value: 'FLOOR', label: 'Floor' },
    { value: 'AREA', label: 'Area / Zone' },
    { value: 'ROOM', label: 'Room' },
    { value: 'EQUIPMENT_GROUP', label: 'Equipment Bay' },
] as const;

const rank = (type?: string | null) => LOCATION_TYPES.findIndex(t => t.value === (type || '').toUpperCase());
const LAST = LOCATION_TYPES.length - 1;

export const locationTypeLabel = (type?: string | null) => LOCATION_TYPES[rank(type)]?.label ?? 'Location';

/** "Floor (Level 2)". */
export const locationLevelName = (type: string | null | undefined, depth: number) =>
    `${locationTypeLabel(type)} (Level ${depth + 1})`;

/** A child sits below its parent; Equipment Bay is the last level, so bays may hold bays. */
export const isValidChildType = (parentType: string | null | undefined, childType: string) => {
    if (!parentType) return rank(childType) !== -1;
    const p = rank(parentType);
    const c = rank(childType);
    if (c === -1) return false;
    if (p === -1) return true;
    return c > p || (p === LAST && c === LAST);
};

/** The first type allowed under a parent (Site at the top level). */
export const nextTypeBelow = (parentType: string | null | undefined): string => {
    if (!parentType) return 'SITE';
    const p = rank(parentType);
    if (p === -1) return 'BUILDING';
    return LOCATION_TYPES[Math.min(p + 1, LAST)].value;
};

/** Types that may be chosen under a parent. */
export const typesAllowedUnder = (parentType: string | null | undefined) =>
    LOCATION_TYPES.filter(t => isValidChildType(parentType, t.value));
