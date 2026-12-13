import { useQuery } from '@tanstack/react-query';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { safeUrl } from '@utils/sanitize';
import type { WpMenuProps, Menu } from '@components/WpMenu.types';

export const WpMenu = ({ location, className }: WpMenuProps) => {
  const client = useRestClient();
  const { restUrl } = useWpConfig();

  const {
    data: menu,
    error,
    isLoading,
  } = useQuery<Menu>({
    queryKey: ['wp-menu', location],
    queryFn: () => client.get<Menu>(`/menus/v1/locations/${encodeURIComponent(location)}`),
    enabled: !!location && !!restUrl,
  });

  if (isLoading) return <div>Loading menu...</div>;

  if (error) return <div>Menu loading error</div>;

  return (
    <nav className={className}>
      {menu?.items?.map((item) => {
        const href = safeUrl(item.url);
        return href ? (
          <a key={item.ID} href={href}>
            {item.title}
          </a>
        ) : (
          <span key={item.ID}>{item.title}</span>
        );
      })}
    </nav>
  );
};
