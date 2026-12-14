/**
 * @jest-environment node
 */
import { getEnvVar, readEnv } from '@utils/env';
import { getEnvConfig } from '@core/config';

const KEYS = [
  'REACT_APP_WP_REST_URL',
  'REACT_APP_WP_GRAPHQL_URL',
  'REACT_APP_JWT_AUTH_URL',
  'REACT_APP_JWT_REFRESH_URL',
  'REACT_APP_CACHE_TTL',
];
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

test('readEnv returns strings and hides a missing process', () => {
  expect(readEnv(() => 'x')).toBe('x');
  expect(readEnv(() => 42)).toBeUndefined();
  expect(
    readEnv(() => {
      throw new ReferenceError('process is not defined');
    })
  ).toBeUndefined();
});

test('getEnvConfig reads the REACT_APP_* variables', () => {
  process.env.REACT_APP_WP_REST_URL = 'https://site.test/wp-json';
  process.env.REACT_APP_WP_GRAPHQL_URL = 'https://site.test/graphql';
  process.env.REACT_APP_JWT_AUTH_URL = 'https://site.test/wp-json/jwt-auth/v1/token';
  process.env.REACT_APP_JWT_REFRESH_URL = 'https://site.test/refresh';
  process.env.REACT_APP_CACHE_TTL = '1000';
  expect(getEnvConfig()).toEqual({
    restUrl: 'https://site.test/wp-json',
    graphqlUrl: 'https://site.test/graphql',
    authUrl: 'https://site.test/wp-json/jwt-auth/v1/token',
    refreshUrl: 'https://site.test/refresh',
    cacheTtl: 1000,
  });
  expect(getEnvVar('REACT_APP_CACHE_TTL')).toBe('1000');
});

test('getEnvConfig falls back to defaults', () => {
  for (const k of KEYS) delete process.env[k];
  expect(getEnvConfig()).toEqual({
    restUrl: '',
    graphqlUrl: '',
    authUrl: '',
    refreshUrl: '',
    cacheTtl: 300000,
  });
});
