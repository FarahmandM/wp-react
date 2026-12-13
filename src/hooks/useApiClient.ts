import { useRestClient } from '@components/providers/WpConfigProvider';
import type { WpRestClient } from '@api/WpRestClient';

/**
 * The authenticated REST client for the nearest `WpConfigProvider`.
 *
 * It attaches the access token only to configured WordPress origins, refreshes the token on
 * a 401 (one shared refresh for concurrent requests) and retries the request once.
 */
export const useApiClient = (): WpRestClient => useRestClient();
