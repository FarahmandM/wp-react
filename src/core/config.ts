import { WpConfig } from '@models/config';
import { readEnv } from '@utils/env';

declare const process: { env: Record<string, string | undefined> };

const parseTtl = (value: string | undefined): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 300000;
};

/**
 * Defaults read from `REACT_APP_*` environment variables. Each is written out in full
 * (`process.env.REACT_APP_…`) so bundlers that replace these expressions at build time
 * (Create React App, webpack DefinePlugin, Vite `define`) provide the values in the browser.
 */
export const getEnvConfig = (): WpConfig => ({
  restUrl:
    readEnv(() => {
      return process.env.REACT_APP_WP_REST_URL;
    }) || '',
  graphqlUrl:
    readEnv(() => {
      return process.env.REACT_APP_WP_GRAPHQL_URL;
    }) || '',
  authUrl:
    readEnv(() => {
      return process.env.REACT_APP_JWT_AUTH_URL;
    }) || '',
  refreshUrl:
    readEnv(() => {
      return process.env.REACT_APP_JWT_REFRESH_URL;
    }) || '',
  cacheTtl: parseTtl(
    readEnv(() => {
      return process.env.REACT_APP_CACHE_TTL;
    })
  ),
});

let config: WpConfig = getEnvConfig();

/** Sets the global config used when no `WpConfigProvider` is present. */
export const initialize = (userConfig: Partial<WpConfig>): void => {
  config = { ...config, ...userConfig };
};

export const getConfig = (): WpConfig => config;
