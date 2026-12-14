import React, { createContext, useContext, useMemo } from 'react';
import { WpConfig } from '@models/config';
import { getConfig } from '@core/config';
import { configureTokenStorage } from '@utils/auth';
import { WpRestClient } from '@api/WpRestClient';

interface ConfigProviderProps {
  /** Overrides for this subtree. Omit to use the global/env config. */
  config?: Partial<WpConfig>;
  children: React.ReactNode;
  /**
   * If true, values not given in `config` come from the global config
   * (`initializeWpReact()` and `REACT_APP_*` environment variables) when there is no parent provider.
   * @default true
   */
  loadEnvDefaults?: boolean;
}

const ConfigContext = createContext<WpConfig | null>(null);
const RestClientContext = createContext<WpRestClient | null>(null);

/** A key that only changes when the config's content changes, so inline objects don't rebuild clients. */
const configKey = (config: Partial<WpConfig>): string =>
  JSON.stringify(config, (key, value) =>
    key === 'tokenStorage' && typeof value === 'object' ? '[custom]' : value
  );

const EMPTY: Partial<WpConfig> = {};

export const WpConfigProvider: React.FC<ConfigProviderProps> = ({
  config = EMPTY,
  children,
  loadEnvDefaults = true,
}) => {
  if ((config as WpConfig).applicationPassword) {
    throw new Error(
      'wp-react: never pass applicationPassword to WpConfigProvider. It would be sent to the ' +
        'browser. Use it only in server code (e.g. createServerClient or prefetch helpers).'
    );
  }
  const parentConfig = useContext(ConfigContext);
  const key = configKey(config);

  const fullConfig = useMemo<WpConfig>(() => {
    const base = parentConfig ?? (loadEnvDefaults ? getConfig() : {});
    return { ...base, ...config };
    // `key` tracks the content of `config`, so an inline config object does not rebuild
    // the clients on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parentConfig, key, loadEnvDefaults, config.tokenStorage]);

  // Must happen before children (e.g. WpAuthProvider) read tokens in their effects,
  // which run before this component's effects. configureTokenStorage is idempotent.
  if (fullConfig.tokenStorage) configureTokenStorage(fullConfig.tokenStorage);

  const client = useMemo(() => WpRestClient.fromConfig(fullConfig), [fullConfig]);

  return (
    <ConfigContext.Provider value={fullConfig}>
      <RestClientContext.Provider value={client}>{children}</RestClientContext.Provider>
    </ConfigContext.Provider>
  );
};

/** The effective config: the nearest `WpConfigProvider`, else the global config. */
export const useWpConfig = (): WpConfig => useContext(ConfigContext) ?? getConfig();

/**
 * The shared REST client for the nearest `WpConfigProvider`. It attaches the access token
 * (only to configured origins) and refreshes it on 401.
 */
export const useRestClient = (): WpRestClient => {
  const shared = useContext(RestClientContext);
  const config = useWpConfig();
  const fallback = useMemo(
    () => (shared ? null : WpRestClient.fromConfig(config)),
    [shared, config]
  );
  return (shared ?? fallback)!;
};
