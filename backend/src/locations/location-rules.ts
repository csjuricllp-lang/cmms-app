/**
 * Pure rules for the location tree: type order, duplicate names and the
 * import plan. Kept free of Prisma so they can be unit tested directly.
 */

/** Location types from the top of the tree to the bottom. */
export const LOCATION_TYPES = [
  'SITE',
  'BUILDING',
  'FLOOR',
  'AREA',
  'ROOM',
  'EQUIPMENT_GROUP',
] as const;
export type LocationTypeValue = (typeof LOCATION_TYPES)[number];

export const LOCATION_TYPE_LABELS: Record<LocationTypeValue, string> = {
  SITE: 'Site',
  BUILDING: 'Building',
  FLOOR: 'Floor',
  AREA: 'Area / Zone',
  ROOM: 'Room',
  EQUIPMENT_GROUP: 'Equipment Bay',
};

export const LOCATION_STATUSES = [
  'OPERATIONAL',
  'DOWN',
  'PENDING_APPROVAL',
  'MAINTENANCE',
  'STANDBY',
  'DECOMMISSIONED',
  'DISPOSED',
  'EMERGENCY_STOP',
] as const;

export const LOCATION_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'NONE'] as const;

const LAST_TYPE = LOCATION_TYPES[LOCATION_TYPES.length - 1];

export const typeRank = (type?: string | null) =>
  LOCATION_TYPES.indexOf(String(type || '').toUpperCase() as LocationTypeValue);

export const typeLabel = (type?: string | null) =>
  LOCATION_TYPE_LABELS[String(type || '').toUpperCase() as LocationTypeValue] || 'Location';

/** "Building (Level 2)": what the tree shows next to a location. */
export const levelName = (type: string | null | undefined, depth: number) =>
  `${typeLabel(type)} (Level ${depth + 1})`;

/**
 * Turns user input into a location type: accepts the stored value
 * (EQUIPMENT_GROUP), the label (Equipment Bay) and older words for an area.
 */
export function parseLocationType(raw: unknown): LocationTypeValue | undefined {
  const text = String(raw ?? '').trim().toUpperCase().replace(/[\s/-]+/g, '_');
  if (!text) return undefined;
  if ((LOCATION_TYPES as readonly string[]).includes(text)) return text as LocationTypeValue;
  const aliases: Record<string, LocationTypeValue> = {
    FACILITY: 'SITE',
    PLANT: 'SITE',
    ZONE: 'AREA',
    AREA_ZONE: 'AREA',
    DEPARTMENT: 'AREA',
    SECTOR: 'AREA',
    OFFICE: 'ROOM',
    EQUIPMENT_BAY: 'EQUIPMENT_GROUP',
    BAY: 'EQUIPMENT_GROUP',
  };
  return aliases[text];
}

/**
 * A child must sit below its parent: a Floor can hold an Area but not a
 * Building. Equipment Bay is the last level, so bays may hold bays.
 * A top-level location may be any type.
 */
export function isValidChildType(parentType: string | null | undefined, childType: string) {
  if (!parentType) return typeRank(childType) !== -1;
  const parent = typeRank(parentType);
  const child = typeRank(childType);
  if (child === -1) return false;
  if (parent === -1) return true;
  return child > parent || (parent === typeRank(LAST_TYPE) && child === parent);
}

/** The first type allowed under a parent (Site for a top-level location). */
export function nextTypeBelow(parentType: string | null | undefined): LocationTypeValue {
  if (!parentType) return 'SITE';
  const rank = typeRank(parentType);
  if (rank === -1) return 'BUILDING';
  return LOCATION_TYPES[Math.min(rank + 1, LOCATION_TYPES.length - 1)];
}

export function childTypeError(
  childName: string,
  childType: string,
  parentName: string,
  parentType: string,
) {
  return `"${childName}" is a ${typeLabel(childType)} and cannot be placed under "${parentName}" (${typeLabel(
    parentType,
  )}). Choose a type below ${typeLabel(parentType)}, such as ${typeLabel(nextTypeBelow(parentType))}.`;
}

export interface TreeNode {
  id: string;
  name: string;
  parentId: string | null;
  type: string;
}

/**
 * Types that have to change so every location sits below its parent,
 * worked out from the top of the tree down. A location that was moved
 * without a type of its own, and everything under it, gets the first type
 * allowed under its new parent.
 */
export function computeTypeFixes(nodes: TreeNode[]): { id: string; type: LocationTypeValue }[] {
  const children = new Map<string | null, TreeNode[]>();
  const ids = new Set(nodes.map((n) => n.id));
  for (const n of nodes) {
    const key = n.parentId && ids.has(n.parentId) ? n.parentId : null;
    const list = children.get(key) || [];
    list.push(n);
    children.set(key, list);
  }
  const fixes: { id: string; type: LocationTypeValue }[] = [];
  const visited = new Set<string>();
  const walk = (parentType: string | null, list: TreeNode[]) => {
    for (const n of list) {
      if (visited.has(n.id)) continue;
      visited.add(n.id);
      let type = n.type;
      if (!isValidChildType(parentType, type)) {
        type = nextTypeBelow(parentType);
        fixes.push({ id: n.id, type: type as LocationTypeValue });
      }
      walk(type, children.get(n.id) || []);
    }
  };
  walk(null, children.get(null) || []);
  return fixes;
}

/** Name comparison used for duplicates: case, outer and repeated spaces ignored. */
export const nameKey = (name: unknown) =>
  String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Ids of a location and everything below it. */
export function subtreeIds(nodes: { id: string; parentId: string | null }[], rootId: string) {
  const children = new Map<string, string[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const list = children.get(n.parentId) || [];
    list.push(n.id);
    children.set(n.parentId, list);
  }
  const out = [rootId];
  const seen = new Set(out);
  for (let i = 0; i < out.length; i++) {
    for (const c of children.get(out[i]) || []) {
      if (!seen.has(c)) {
        seen.add(c);
        out.push(c);
      }
    }
  }
  return out;
}

/** Path from the top of the tree: "Main Plant > Building A > Floor 1". */
export function pathOf(nodes: Map<string, { name: string; parentId: string | null }>, id: string) {
  const names: string[] = [];
  const seen = new Set<string>();
  let cur = nodes.get(id);
  let curId = id;
  while (cur && !seen.has(curId)) {
    seen.add(curId);
    names.unshift(cur.name);
    if (!cur.parentId) break;
    curId = cur.parentId;
    cur = nodes.get(curId);
  }
  return names.join(' > ');
}

/** Locations in tree order (each parent before its children, names A to Z). */
export function treeOrder<T extends { id: string; name: string; parentId: string | null }>(nodes: T[]): T[] {
  const ids = new Set(nodes.map((n) => n.id));
  const children = new Map<string | null, T[]>();
  for (const n of nodes) {
    const key = n.parentId && ids.has(n.parentId) ? n.parentId : null;
    const list = children.get(key) || [];
    list.push(n);
    children.set(key, list);
  }
  for (const list of children.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  const out: T[] = [];
  const seen = new Set<string>();
  const walk = (list: T[]) => {
    for (const n of list) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      out.push(n);
      walk(children.get(n.id) || []);
    }
  };
  walk(children.get(null) || []);
  return out;
}

// ---------------------------------------------------------------------------
// Import plan
// ---------------------------------------------------------------------------

export interface ImportFields {
  name: string;
  type: LocationTypeValue;
  description?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status?: string;
  priority?: string;
  timezone?: string;
}

export type ParentRef = { id: string } | { row: number } | null;

export type ImportAction =
  | { kind: 'create'; row: number; parent: ParentRef; fields: ImportFields }
  | { kind: 'update'; row: number; id: string; parent: ParentRef | undefined; fields: Partial<ImportFields> & { name: string; type: LocationTypeValue } };

export interface ImportPlan {
  actions: ImportAction[];
  errors: { row: number; reason: string }[];
}

const pick = (row: Record<string, unknown>, ...keys: string[]) => {
  const lower = new Map(Object.keys(row).map((k) => [k.trim().toLowerCase().replace(/[\s_]+/g, ''), k]));
  for (const key of keys) {
    const actual = lower.get(key.toLowerCase().replace(/[\s_]+/g, ''));
    if (actual !== undefined) {
      const v = row[actual];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
  }
  return undefined;
};

/** Undo the leading quote the export adds to protect cells such as "=Sum". */
const unprotect = (v: unknown) => {
  const s = String(v ?? '').trim();
  return /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s;
};

/**
 * Checks every row of an import file and works out what to create and
 * update. Nothing is written when any row has an error, so the caller can
 * apply the plan as a whole or not at all.
 *
 * - A row with an ID that exists updates that location (export > edit > import).
 * - A parent is found by Parent ID, Parent Path ("Site > Building") or a
 *   parent name that matches exactly one location; it may also be a row
 *   higher up in the same file.
 * - A name already used under the same parent is reported, not duplicated.
 */
export function planImport(rows: Record<string, unknown>[], existing: TreeNode[]): ImportPlan {
  const errors: { row: number; reason: string }[] = [];
  const actions: ImportAction[] = [];

  const byId = new Map(existing.map((n) => [n.id, n]));
  // Final state of every location the file knows about, keyed by "id:<id>" or "row:<n>".
  type Node = { key: string; name: string; parentKey: string | null; type: string };
  const nodes = new Map<string, Node>();
  for (const n of existing) {
    nodes.set(`id:${n.id}`, {
      key: `id:${n.id}`,
      name: n.name,
      parentKey: n.parentId && byId.has(n.parentId) ? `id:${n.parentId}` : null,
      type: n.type,
    });
  }
  const findChildren = (parentKey: string | null, name: string) =>
    [...nodes.values()].filter((n) => n.parentKey === parentKey && nameKey(n.name) === nameKey(name));
  const isAncestor = (maybeAncestor: string, key: string | null) => {
    const seen = new Set<string>();
    let cur = key;
    while (cur && !seen.has(cur)) {
      if (cur === maybeAncestor) return true;
      seen.add(cur);
      cur = nodes.get(cur)?.parentKey ?? null;
    }
    return false;
  };
  const describe = (key: string | null) => (key ? nodes.get(key)?.name ?? 'its parent' : 'the top level');

  rows.forEach((row, index) => {
    const rowNo = index + 2; // header is row 1 in the file
    const hasAnyValue = Object.values(row || {}).some((v) => v !== undefined && v !== null && String(v).trim() !== '');
    if (!hasAnyValue) return;
    const fail = (reason: string) => errors.push({ row: rowNo, reason });

    const name = unprotect(pick(row, 'Name')).slice(0, 255);
    if (!name) return fail('Name is empty.');

    const rawId = pick(row, 'ID', 'Id');
    const id = rawId !== undefined ? String(rawId).trim() : '';
    if (id && !byId.has(id)) {
      return fail(`ID ${id} was not found. Clear the ID cell to create a new location.`);
    }

    // Parent
    let parentKey: string | null | undefined; // undefined = not given
    const rawParentId = pick(row, 'Parent ID', 'ParentId');
    const rawPath = pick(row, 'Parent Path', 'ParentPath');
    const rawParentName = pick(row, 'Parent', 'Parent Name', 'ParentName');
    let idKey: string | undefined;
    if (rawParentId !== undefined) {
      const pid = String(rawParentId).trim();
      if (!byId.has(pid)) return fail(`Parent ID ${pid} was not found.`);
      idKey = `id:${pid}`;
    }
    let pathKey: string | null | undefined;
    if (rawPath !== undefined) {
      const parts = unprotect(rawPath).split('>').map((s) => s.trim()).filter(Boolean);
      let cur: string | null = null;
      for (const part of parts) {
        const match = findChildren(cur, part);
        if (match.length !== 1) {
          return fail(
            match.length === 0
              ? `Parent path "${parts.join(' > ')}": "${part}" was not found under ${describe(cur)}.`
              : `Parent path "${parts.join(' > ')}": "${part}" matches ${match.length} locations under ${describe(cur)}.`,
          );
        }
        cur = match[0].key;
      }
      pathKey = cur;
    }
    if (idKey !== undefined && pathKey !== undefined && idKey !== pathKey) {
      return fail('Parent Path and Parent ID point to different locations. Clear one of them.');
    }
    if (idKey !== undefined || pathKey !== undefined) {
      parentKey = idKey ?? pathKey;
    } else if (rawParentName !== undefined) {
      const pname = unprotect(rawParentName);
      const match = [...nodes.values()].filter((n) => nameKey(n.name) === nameKey(pname));
      if (match.length === 0) return fail(`Parent "${pname}" was not found.`);
      if (match.length > 1) {
        return fail(
          `Parent "${pname}" matches ${match.length} locations. Use the Parent Path column (for example "Site > Building") or Parent ID.`,
        );
      }
      parentKey = match[0].key;
    }

    const selfKey = id ? `id:${id}` : `row:${rowNo}`;
    const current = id ? nodes.get(selfKey)! : undefined;
    const finalParentKey = parentKey !== undefined ? parentKey : current ? current.parentKey : null;
    if (id && finalParentKey && (finalParentKey === selfKey || isAncestor(selfKey, finalParentKey))) {
      return fail('A location cannot be placed under itself or one of its own sub-locations.');
    }
    const parentType = finalParentKey ? nodes.get(finalParentKey)?.type ?? null : null;

    // Type
    const rawType = pick(row, 'Type');
    let type: LocationTypeValue;
    if (rawType !== undefined) {
      const parsed = parseLocationType(rawType);
      if (!parsed) {
        return fail(`Type "${rawType}" is not valid. Use one of: ${LOCATION_TYPES.map((t) => typeLabel(t)).join(', ')}.`);
      }
      type = parsed;
    } else if (current && isValidChildType(parentType, current.type)) {
      type = current.type as LocationTypeValue;
    } else {
      type = nextTypeBelow(parentType);
    }
    if (!isValidChildType(parentType, type)) {
      return fail(childTypeError(name, type, describe(finalParentKey), parentType!));
    }

    // Duplicate name under the same parent
    const clash = findChildren(finalParentKey, name).filter((n) => n.key !== selfKey);
    if (clash.length > 0) {
      return fail(
        clash[0].key.startsWith('row:')
          ? `"${name}" appears twice under ${describe(finalParentKey)} in this file (also row ${clash[0].key.slice(4)}).`
          : `"${name}" already exists under ${describe(finalParentKey)}. Put its ID in the ID column to update it.`,
      );
    }

    // Other fields
    const fields: Partial<ImportFields> = {};
    const num = (label: string, raw: unknown, min: number, max: number) => {
      if (raw === undefined) return undefined;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < min || n > max) {
        fail(`${label} "${raw}" must be a number between ${min} and ${max}.`);
        return null;
      }
      return n;
    };
    const lat = num('Latitude', pick(row, 'Latitude'), -90, 90);
    const lng = num('Longitude', pick(row, 'Longitude'), -180, 180);
    if (lat === null || lng === null) return;
    if (lat !== undefined) fields.latitude = lat;
    if (lng !== undefined) fields.longitude = lng;

    const rawStatus = pick(row, 'Status');
    if (rawStatus !== undefined) {
      const s = String(rawStatus).trim().toUpperCase().replace(/[\s-]+/g, '_');
      if (!(LOCATION_STATUSES as readonly string[]).includes(s)) {
        return fail(`Status "${rawStatus}" is not valid. Use one of: ${LOCATION_STATUSES.join(', ')}.`);
      }
      fields.status = s;
    }
    const rawPriority = pick(row, 'Priority');
    if (rawPriority !== undefined) {
      const p = String(rawPriority).trim().toUpperCase();
      if (!(LOCATION_PRIORITIES as readonly string[]).includes(p)) {
        return fail(`Priority "${rawPriority}" is not valid. Use one of: ${LOCATION_PRIORITIES.join(', ')}.`);
      }
      fields.priority = p;
    }
    const tz = pick(row, 'Timezone', 'Time Zone');
    if (tz !== undefined) fields.timezone = String(tz).trim().slice(0, 64);
    const address = pick(row, 'Address');
    if (address !== undefined) fields.address = unprotect(address).slice(0, 500);
    const description = pick(row, 'Description');
    if (description !== undefined) fields.description = unprotect(description).slice(0, 2000);

    const parentRef = (key: string | null): ParentRef =>
      key === null ? null : key.startsWith('id:') ? { id: key.slice(3) } : { row: Number(key.slice(4)) };

    if (id) {
      actions.push({
        kind: 'update',
        row: rowNo,
        id,
        parent: parentKey !== undefined ? parentRef(parentKey) : undefined,
        fields: { ...fields, name, type },
      });
    } else {
      actions.push({ kind: 'create', row: rowNo, parent: parentRef(finalParentKey), fields: { ...fields, name, type } });
    }
    nodes.set(selfKey, { key: selfKey, name, parentKey: finalParentKey, type });
  });

  return { actions, errors };
}
