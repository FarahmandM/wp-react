import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { safeUrl } from '@utils/sanitize';
import { buildMenuTree } from '@utils/menus';
import type { WpApiError } from '@api/WpRestClient';
import type {
  WpMenuProps,
  Menu,
  MenuItem,
  MenuTreeItem,
  WpMenuErrorInfo,
  WpMenuErrorReason,
} from '@components/WpMenu.types';

const PLUGIN_HINT =
  'Install and activate the "WP-REST-API V2 Menus" plugin, or register a compatible ' +
  '/menus/v1/locations/<location> route (see the wp-react docs for a snippet).';

/** Turns a failed menu request into a reason and a message that says how to fix it. */
export const describeMenuError = (error: Error, location: string): WpMenuErrorInfo => {
  const { status, code } = error as Partial<WpApiError>;
  let reason: WpMenuErrorReason = 'error';
  let message = `wp-react: could not load the menu at location "${location}": ${error.message}`;
  if (code === 'rest_no_route') {
    reason = 'no-route';
    message = `wp-react: WordPress has no menu endpoint (/wp-json/menus/v1). ${PLUGIN_HINT}`;
  } else if (status === 404) {
    reason = 'not-found';
    message =
      `wp-react: no menu is assigned to the location "${location}". Check the location key at ` +
      '/wp-json/menus/v1/locations and assign a menu in Appearance > Menus > Manage Locations.';
  }
  return { reason, message, error };
};

/** Each problem is logged once per page load, not on every render or retry. */
const logged = new Set<string>();
const logOnce = (info: WpMenuErrorInfo) => {
  if (logged.has(info.message)) return;
  logged.add(info.message);
  console.error(info.message);
};

/** 4xx errors (missing route, missing menu, no permission) will not fix themselves on retry. */
const retry = (failureCount: number, error: Error) => {
  const status = (error as Partial<WpApiError>).status;
  return !(status !== undefined && status >= 400 && status < 500) && failureCount < 2;
};

const MenuLink = ({ item }: { item: MenuItem }) => {
  const href = safeUrl(item.url);
  const newWindow = item.target === '_blank';
  return href ? (
    <a
      href={href}
      target={newWindow ? '_blank' : undefined}
      rel={newWindow ? 'noopener noreferrer' : undefined}
    >
      {item.title}
    </a>
  ) : (
    <span>{item.title}</span>
  );
};

const MenuList = ({ items, className }: { items: MenuTreeItem[]; className: string }) => (
  <ul className={className}>
    {items.map((item) => (
      <li
        key={item.ID}
        className={item.children.length ? 'menu-item menu-item-has-children' : 'menu-item'}
      >
        <MenuLink item={item} />
        {item.children.length > 0 && <MenuList items={item.children} className="sub-menu" />}
      </li>
    ))}
  </ul>
);

export const WpMenu = ({
  location,
  className,
  nested = false,
  loadingFallback = <div>Loading menu...</div>,
  errorFallback,
}: WpMenuProps) => {
  const client = useRestClient();
  const { restUrl } = useWpConfig();

  const {
    data: menu,
    error,
    isLoading,
  } = useQuery<Menu, Error>({
    queryKey: ['wp-menu', location],
    queryFn: () => client.get<Menu>(`/menus/v1/locations/${encodeURIComponent(location)}`),
    enabled: !!location && !!restUrl,
    retry,
  });

  const tree = React.useMemo(
    () => (nested ? buildMenuTree(menu?.items) : null),
    [nested, menu?.items]
  );
  const info = React.useMemo(
    () => (error ? describeMenuError(error, location) : null),
    [error, location]
  );
  React.useEffect(() => {
    if (info) logOnce(info);
  }, [info]);

  if (isLoading) return <>{loadingFallback}</>;

  if (info) {
    if (errorFallback !== undefined) {
      return <>{typeof errorFallback === 'function' ? errorFallback(info) : errorFallback}</>;
    }
    return <div data-wp-menu-error={info.reason}>Menu loading error</div>;
  }

  return (
    <nav className={className}>
      {tree
        ? tree.length > 0 && <MenuList items={tree} className="menu" />
        : menu?.items?.map((item) => <MenuLink key={item.ID} item={item} />)}
    </nav>
  );
};
