import {
  computeTypeFixes,
  isValidChildType,
  levelName,
  nextTypeBelow,
  parseLocationType,
  pathOf,
  planImport,
  subtreeIds,
  treeOrder,
} from './location-rules';

const tree = [
  { id: 'site', name: 'Main Plant', parentId: null, type: 'SITE' },
  { id: 'bA', name: 'Building A', parentId: 'site', type: 'BUILDING' },
  { id: 'bB', name: 'Building B', parentId: 'site', type: 'BUILDING' },
  { id: 'fA1', name: 'Floor 1', parentId: 'bA', type: 'FLOOR' },
  { id: 'fB1', name: 'Floor 1', parentId: 'bB', type: 'FLOOR' },
];

describe('location type order', () => {
  it('allows a child only below its parent', () => {
    expect(isValidChildType('SITE', 'BUILDING')).toBe(true);
    expect(isValidChildType('SITE', 'AREA')).toBe(true); // levels may be skipped
    expect(isValidChildType('FLOOR', 'BUILDING')).toBe(false);
    expect(isValidChildType('SITE', 'SITE')).toBe(false);
    expect(isValidChildType('EQUIPMENT_GROUP', 'EQUIPMENT_GROUP')).toBe(true); // last level may nest
    expect(isValidChildType(null, 'ROOM')).toBe(true); // top level may be any type
  });

  it('suggests the first type below a parent', () => {
    expect(nextTypeBelow(null)).toBe('SITE');
    expect(nextTypeBelow('SITE')).toBe('BUILDING');
    expect(nextTypeBelow('ROOM')).toBe('EQUIPMENT_GROUP');
    expect(nextTypeBelow('EQUIPMENT_GROUP')).toBe('EQUIPMENT_GROUP');
  });

  it('reads types from labels and older words', () => {
    expect(parseLocationType('Equipment Bay')).toBe('EQUIPMENT_GROUP');
    expect(parseLocationType('area / zone')).toBe('AREA');
    expect(parseLocationType('Department')).toBe('AREA');
    expect(parseLocationType('floor')).toBe('FLOOR');
    expect(parseLocationType('Warehouse')).toBeUndefined();
  });

  it('labels levels by type, not by depth', () => {
    expect(levelName('FLOOR', 1)).toBe('Floor (Level 2)');
    expect(levelName('SITE', 0)).toBe('Site (Level 1)');
  });

  it('fixes a branch that sits at or above its parent, top down', () => {
    const nodes = [
      { id: 'p', name: 'Plant', parentId: null, type: 'SITE' },
      { id: 'a', name: 'Moved site', parentId: 'p', type: 'SITE' },
      { id: 'b', name: 'Its building', parentId: 'a', type: 'BUILDING' },
      { id: 'c', name: 'Its area', parentId: 'b', type: 'AREA' },
    ];
    expect(computeTypeFixes(nodes)).toEqual([
      { id: 'a', type: 'BUILDING' },
      { id: 'b', type: 'FLOOR' },
    ]);
    expect(computeTypeFixes(tree)).toEqual([]);
  });
});

describe('tree helpers', () => {
  it('lists a branch, a path and a parent-first order', () => {
    expect(subtreeIds(tree, 'bA')).toEqual(['bA', 'fA1']);
    const byId = new Map(tree.map((n) => [n.id, n]));
    expect(pathOf(byId, 'fB1')).toBe('Main Plant > Building B > Floor 1');
    const order = treeOrder([...tree].reverse()).map((n) => n.id);
    expect(order.indexOf('site')).toBeLessThan(order.indexOf('bA'));
    expect(order.indexOf('bA')).toBeLessThan(order.indexOf('fA1'));
  });
});

describe('planImport', () => {
  it('creates new rows and links children to rows above them', () => {
    const plan = planImport(
      [
        { Name: 'Building C', 'Parent Path': 'Main Plant' },
        { Name: 'Floor 1', Parent: 'Building C' },
      ],
      tree,
    );
    expect(plan.errors).toEqual([]);
    expect(plan.actions).toEqual([
      { kind: 'create', row: 2, parent: { id: 'site' }, fields: { name: 'Building C', type: 'BUILDING' } },
      { kind: 'create', row: 3, parent: { row: 2 }, fields: { name: 'Floor 1', type: 'FLOOR' } },
    ]);
  });

  it('updates a location when its ID is given (export, edit, import)', () => {
    const plan = planImport([{ ID: 'bA', Name: 'Building A (North)', Type: 'BUILDING', 'Parent ID': 'site' }], tree);
    expect(plan.errors).toEqual([]);
    expect(plan.actions[0]).toMatchObject({ kind: 'update', id: 'bA', fields: { name: 'Building A (North)' } });
  });

  it('refuses a parent name that matches more than one location', () => {
    const plan = planImport([{ Name: 'Room 5', Parent: 'Floor 1' }], tree);
    expect(plan.actions).toEqual([]);
    expect(plan.errors[0].reason).toContain('matches 2 locations');
  });

  it('resolves the same name through its parent path', () => {
    const plan = planImport([{ Name: 'Room 5', 'Parent Path': 'Main Plant > Building B > Floor 1' }], tree);
    expect(plan.errors).toEqual([]);
    expect(plan.actions[0]).toMatchObject({ parent: { id: 'fB1' }, fields: { type: 'AREA' } });
  });

  it('reports duplicates instead of creating them', () => {
    const existingClash = planImport([{ Name: 'building a', 'Parent Path': 'Main Plant' }], tree);
    expect(existingClash.errors[0].reason).toContain('already exists under Main Plant');

    const inFile = planImport(
      [
        { Name: 'Pump House', 'Parent Path': 'Main Plant' },
        { Name: 'Pump house', 'Parent Path': 'Main Plant' },
      ],
      tree,
    );
    expect(inFile.errors[0]).toMatchObject({ row: 3 });
    expect(inFile.errors[0].reason).toContain('appears twice');
  });

  it('rejects a type above the parent, unknown values and bad coordinates', () => {
    const plan = planImport(
      [
        { Name: 'Annex', Type: 'Site', 'Parent Path': 'Main Plant > Building A' },
        { Name: 'Store', Type: 'Warehouse' },
        { Name: 'Yard', Latitude: '123' },
        { Name: 'Gate', Status: 'Broken' },
      ],
      tree,
    );
    expect(plan.actions).toEqual([]);
    expect(plan.errors.map((e) => e.row)).toEqual([2, 3, 4, 5]);
    expect(plan.errors[0].reason).toContain('cannot be placed under "Building A"');
  });

  it('does not let a location be moved under its own branch', () => {
    const plan = planImport([{ ID: 'bA', Name: 'Building A', 'Parent ID': 'fA1' }], tree);
    expect(plan.errors[0].reason).toContain('under itself');
  });

  it('flags a parent path and parent ID that disagree', () => {
    const plan = planImport([{ Name: 'X', 'Parent ID': 'bA', 'Parent Path': 'Main Plant > Building B' }], tree);
    expect(plan.errors[0].reason).toContain('different locations');
  });

  it('skips blank rows and undoes the export formula guard', () => {
    const plan = planImport([{ Name: '', Type: '' }, { Name: "'=Tank", 'Parent Path': 'Main Plant' }], tree);
    expect(plan.errors).toEqual([]);
    expect(plan.actions).toHaveLength(1);
    expect(plan.actions[0].fields.name).toBe('=Tank');
  });
});
