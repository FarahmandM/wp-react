import type { ReactNode } from 'react';

/** Why a menu could not be loaded. */
export type WpMenuErrorReason =
  /** WordPress has no `/menus/v1` route: the WP-REST-API V2 Menus plugin (or a compatible snippet) is missing. */
  | 'no-route'
  /** The route exists but no menu is assigned to this location. */
  | 'not-found'
  /** Any other failure (network, server error, permissions). */
  | 'error';

export interface WpMenuErrorInfo {
  reason: WpMenuErrorReason;
  /** A message for developers explaining the cause and the fix. */
  message: string;
  error: Error;
}

interface WpMenuProps {
  /** Theme menu location, e.g. `primary`. List them at `/wp-json/menus/v1/locations`. */
  location: string;
  className?: string;
  /**
   * Render submenus as nested `<ul>` lists (`<ul class="sub-menu">` inside
   * `<li class="menu-item menu-item-has-children">`, the class names WordPress uses).
   * Default false: the links in one row, without lists.
   */
  nested?: boolean;
  /** Shown while loading. Default: "Loading menu...". */
  loadingFallback?: ReactNode;
  /**
   * Shown when the menu cannot be loaded. Default: a short generic message. The detailed
   * cause is always logged to the console.
   */
  errorFallback?: ReactNode | ((info: WpMenuErrorInfo) => ReactNode);
}

interface MenuItem {
  ID: number;
  url: string;
  title: string;
  menu_item_parent?: number | string;
  menu_order?: number;
  target?: string;
  [key: string]: unknown;
}

/** A menu item with its submenu, from `buildMenuTree`. */
interface MenuTreeItem extends MenuItem {
  children: MenuTreeItem[];
}

interface Menu {
  items: MenuItem[];
  [key: string]: unknown;
}

export type { WpMenuProps };
export type { MenuItem };
export type { MenuTreeItem };
export type { Menu };
