import { WpConfig } from '@models/config';
import { getEnvVar } from '@utils/env';

const parseTtl = (value: string | undefined): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 300000;
};

/** Defaults read from `REACT_APP_*` environment variables. */
export const getEnvConfig = (): WpConfig => ({
  restUrl: getEnvVar('REACT_APP_WP_REST_URL') || '',
  graphqlUrl: getEnvVar('REACT_APP_WP_GRAPHQL_URL') || '',
  authUrl: getEnvVar('REACT_APP_JWT_AUTH_URL') || '',
  refreshUrl: getEnvVar('REACT_APP_JWT_REFRESH_URL') || '',
  cacheTtl: parseTtl(getEnvVar('REACT_APP_CACHE_TTL')),
});

let config: WpConfig = getEnvConfig();

/** Sets the global config used when no `WpConfigProvider` is present. */
export const initialize = (userConfig: Partial<WpConfig>): void => {
  config = { ...config, ...userConfig };
};

export const getConfig = (): WpConfig => config;
