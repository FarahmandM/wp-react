import { WpConfig } from '@models/config';
import { configureTokenStorage } from '@utils/auth';
import { initialize } from './config';

/** Replaced with the package version at build time (see rollup.config.ts). */
export const VERSION = '__WP_REACT_VERSION__';

export function initializeWpReact(config: Partial<WpConfig> = {}) {
  initialize(config);
  if (config.tokenStorage) configureTokenStorage(config.tokenStorage);
  return { version: VERSION };
}
