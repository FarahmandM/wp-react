import type { MenuItem, MenuTreeItem } from '@models/components/WpMenu';

const childItems = (item: MenuItem): MenuItem[] =>
  Array.isArray(item.child_items) ? (item.child_items as MenuItem[]) : [];

/**
 * Turns menu items into a tree, for your own menu markup. Reads both formats WordPress menu
 * endpoints use: a flat list with `menu_item_parent`, or children in `child_items` (the
 * WP-REST-API V2 Menus plugin). Items whose parent is missing (e.g. unpublished), or that are
 * their own ancestor, become top-level items, so nothing is lost.
 */
export const buildMenuTree = (items: MenuItem[] | null | undefined): MenuTreeItem[] => {
  const nodes = new Map<number, MenuTreeItem>();
  const parents = new Map<number, number>();
  const queue: Array<{ item: MenuItem; parent: number }> = (items ?? []).map((item) => ({
    item,
    parent: Number(item.menu_item_parent) || 0,
  }));
  for (let i = 0; i < queue.length; i++) {
    const { item, parent } = queue[i];
    if (nodes.has(item.ID)) continue;
    nodes.set(item.ID, { ...item, children: [] });
    parents.set(item.ID, parent);
    for (const child of childItems(item)) queue.push({ item: child, parent: item.ID });
  }

  const isOwnAncestor = (id: number) => {
    const seen = new Set<number>();
    let current = parents.get(id);
    while (current && !seen.has(current)) {
      if (current === id) return true;
      seen.add(current);
      current = parents.get(current);
    }
    return false;
  };

  const roots: MenuTreeItem[] = [];
  for (const [id, node] of nodes) {
    const parent = nodes.get(parents.get(id)!);
    (parent && !isOwnAncestor(id) ? parent.children : roots).push(node);
  }

  // The sort is stable: items without `menu_order` keep the order WordPress sent.
  const byOrder = (a: MenuTreeItem, b: MenuTreeItem) =>
    (Number(a.menu_order) || 0) - (Number(b.menu_order) || 0);
  roots.sort(byOrder);
  for (const node of nodes.values()) node.children.sort(byOrder);
  return roots;
};
