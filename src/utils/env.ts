// Declared locally so the browser library does not depend on @types/node.
declare const process: { env?: Record<string, string | undefined> } | undefined;

export const isBrowser = typeof window !== 'undefined' && typeof window.document !== 'undefined';

/**
 * Reads an environment variable where the bundler provides `process.env`
 * (Create React App, Next.js, webpack DefinePlugin). Returns `undefined` elsewhere.
 * Pass values explicitly via `WpConfigProvider` when your bundler does not (e.g. Vite).
 */
export const getEnvVar = (key: string): string | undefined => {
  try {
    if (typeof process !== 'undefined' && process && process.env) {
      return process.env[key];
    }
  } catch {
    /* process is not defined */
  }
  return undefined;
};
