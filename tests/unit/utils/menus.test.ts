import { buildMenuTree } from '@utils/menus';
import type { MenuItem, MenuTreeItem } from '@models/components/WpMenu';

const item = (
  ID: number,
  parent: number | string = 0,
  extra: Partial<MenuItem> = {}
): MenuItem => ({
  ID,
  title: String(ID),
  url: `/${ID}`,
  menu_item_parent: parent,
  ...extra,
});
/** `1(2(3) 4) 5` */
const shape = (nodes: MenuTreeItem[]): string =>
  nodes.map((n) => n.ID + (n.children.length ? `(${shape(n.children)})` : '')).join(' ');

test('nests a flat list by menu_item_parent, given as number or string', () => {
  expect(shape(buildMenuTree([item(1), item(2, '1'), item(3, 2), item(4, 1), item(5, '0')]))).toBe(
    '1(2(3) 4) 5'
  );
});

test('reads child_items (WP-REST-API V2 Menus plugin)', () => {
  const items = [
    item(1, '0', { child_items: [item(2, '1', { child_items: [item(3, '2')] }), item(4, '1')] }),
    item(5, '0'),
  ];
  expect(shape(buildMenuTree(items))).toBe('1(2(3) 4) 5');
});

test('sorts by menu_order when given, even if a child comes before its parent', () => {
  const items = [
    item(3, 1, { menu_order: 3 }),
    item(2, 1, { menu_order: 2 }),
    item(1, 0, { menu_order: 1 }),
  ];
  expect(shape(buildMenuTree(items))).toBe('1(2 3)');
});

test('keeps items with a missing parent and items in a loop', () => {
  expect(shape(buildMenuTree([item(1), item(2, 99)]))).toBe('1 2');
  expect(shape(buildMenuTree([item(1, 2), item(2, 1), item(3, 1), item(4, 4)]))).toBe('1(3) 2 4');
});

test('accepts no items and does not change its input', () => {
  expect(buildMenuTree(undefined)).toEqual([]);
  const items = [item(1), item(2, 1)];
  const before = JSON.stringify(items);
  buildMenuTree(items);
  expect(JSON.stringify(items)).toBe(before);
});
