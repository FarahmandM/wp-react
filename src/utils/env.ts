// Declared locally so the browser library does not depend on @types/node.
declare const process: { env: Record<string, string | undefined> };

export const isBrowser = typeof window !== 'undefined' && typeof window.document !== 'undefined';

/**
 * Runs `read`, e.g. `() => { return process.env.REACT_APP_WP_REST_URL; }`, and returns
 * `undefined` where `process` does not exist.
 *
 * Keep the block body: Create React App replaces the whole `process.env` with an object
 * literal, and `() => {…}.NAME` would not parse.
 *
 * Bundlers replace `process.env.X` (or `process.env`) at build time but do not define `process`
 * itself in the browser, so a `typeof process` check would hide the values they provide. Write
 * the full `process.env.NAME` expression in `read` so bundlers can find and replace it.
 */
export const readEnv = (read: () => unknown): string | undefined => {
  try {
    const value = read();
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined; // process is not defined
  }
};

/**
 * Reads an environment variable by name where `process.env` exists as an object at run time
 * (Node.js, or a bundler that replaces the whole `process.env`, like Create React App).
 * Bundlers that replace only `process.env.NAME` expressions need `readEnv` with the full
 * expression instead.
 */
export const getEnvVar = (key: string): string | undefined =>
  readEnv(() => {
    return process.env[key];
  });
