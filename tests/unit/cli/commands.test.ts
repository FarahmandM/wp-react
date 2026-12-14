/**
 * @jest-environment node
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { authHeader, mockHttp, requests } from '../../http';

const answers: any[] = [];
jest.mock('../../../src/cli/shared', () => ({
  ...jest.requireActual('../../../src/cli/shared'),
  ask: jest.fn(async () => answers.shift()),
}));

import { checkEnv } from '../../../src/cli/check';
import { runInit } from '../../../src/cli/init';
import { testJwtLogin } from '../../../src/cli/login';

let dir: string;
let cwd: string;
const out: string[] = [];

beforeEach(() => {
  cwd = process.cwd();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-react-cli-'));
  process.chdir(dir);
  process.exitCode = undefined;
  out.length = 0;
  for (const level of ['log', 'warn', 'error'] as const) {
    jest.spyOn(console, level).mockImplementation((...a) => void out.push(a.join(' ')));
  }
});

afterEach(() => {
  process.chdir(cwd);
  fs.rmSync(dir, { recursive: true, force: true });
  jest.restoreAllMocks();
  process.exitCode = undefined;
});

describe('check', () => {
  test('fails without a .env file', async () => {
    await checkEnv();
    expect(process.exitCode).toBe(1);
  });

  test('reports missing keys', async () => {
    fs.writeFileSync('.env', 'REACT_APP_WP_REST_URL="https://s.test/wp-json"\n');
    await checkEnv();
    expect(out.join('\n')).toMatch(/Missing required keys/);
    expect(process.exitCode).toBe(1);
  });

  test('checks every endpoint and waits for the results', async () => {
    fs.writeFileSync(
      '.env',
      [
        'REACT_APP_WP_REST_URL="https://s.test/wp-json"',
        'REACT_APP_WP_GRAPHQL_URL="https://s.test/graphql"',
        'REACT_APP_JWT_AUTH_URL="https://s.test/wp-json/jwt-auth/v1/token"',
      ].join('\n')
    );
    mockHttp((req) => (req.url.endsWith('/graphql') ? { status: 400 } : { status: 200 }));
    await checkEnv();
    expect(requests).toHaveLength(3);
    expect(out.filter((l) => l.startsWith('✅'))).toHaveLength(3);
    expect(process.exitCode).toBeUndefined();
  });

  test('checks the JWT route with an empty POST, as WordPress answers GET with 404', async () => {
    fs.writeFileSync(
      '.env',
      [
        'REACT_APP_WP_REST_URL="https://s.test/wp-json"',
        'REACT_APP_WP_GRAPHQL_URL="https://s.test/graphql"',
        'REACT_APP_JWT_AUTH_URL="https://s.test/wp-json/jwt-auth/v1/token"',
      ].join('\n')
    );
    // Like WordPress with the JWT plugin: the token route exists for POST only.
    mockHttp((req) =>
      req.url.endsWith('/token')
        ? req.method === 'POST'
          ? { status: 403, data: { code: '[jwt_auth] empty_username' } }
          : { status: 404, data: { code: 'rest_no_route' } }
        : { status: 200 }
    );
    await checkEnv();
    const jwt = requests.find((r) => r.url.endsWith('/token'));
    expect(jwt?.method).toBe('POST');
    expect(authHeader(jwt!)).toBeUndefined();
    expect(out.filter((l) => l.startsWith('✅'))).toHaveLength(3);
    expect(process.exitCode).toBeUndefined();
  });

  test('a 404 endpoint fails the check', async () => {
    fs.writeFileSync(
      '.env',
      [
        'REACT_APP_WP_REST_URL="https://s.test/wp-json"',
        'REACT_APP_WP_GRAPHQL_URL="https://s.test/graphql"',
        'REACT_APP_JWT_AUTH_URL="https://s.test/wp-json/jwt-auth/v1/token"',
      ].join('\n')
    );
    mockHttp((req) => (req.url.endsWith('/graphql') ? { status: 404 } : { status: 200 }));
    await checkEnv();
    expect(process.exitCode).toBe(1);
  });
});

describe('init', () => {
  test('writes the chosen file and keeps unrelated variables', async () => {
    fs.writeFileSync('.env.production', 'DATABASE_URL=postgres://x\n');
    mockHttp(() => ({ status: 200 }));
    answers.push({
      REACT_APP_WP_REST_URL: 'https://s.test/wp-json',
      REACT_APP_WP_GRAPHQL_URL: 'https://s.test/graphql',
      REACT_APP_JWT_AUTH_URL: 'https://s.test/wp-json/jwt-auth/v1/token',
      REACT_APP_CACHE_TTL: '1000',
      authType: 'Skip',
      envTarget: '.env.production',
    });
    await runInit([]);
    const content = fs.readFileSync('.env.production', 'utf-8');
    expect(content).toContain('DATABASE_URL=postgres://x');
    expect(content).toContain('REACT_APP_WP_REST_URL="https://s.test/wp-json"');
  });

  test('--dry-run writes nothing', async () => {
    mockHttp(() => ({ status: 200 }));
    answers.push({
      REACT_APP_WP_REST_URL: 'https://s.test/wp-json',
      REACT_APP_WP_GRAPHQL_URL: 'https://s.test/graphql',
      REACT_APP_JWT_AUTH_URL: 'https://s.test/wp-json/jwt-auth/v1/token',
      REACT_APP_CACHE_TTL: '1000',
      authType: 'Skip',
      envTarget: '.env',
    });
    await runInit(['--dry-run']);
    expect(fs.existsSync('.env')).toBe(false);
  });
});

describe('JWT login test', () => {
  test('prints a masked token only', async () => {
    const token = 'header.payload-that-should-stay-secret.signature';
    mockHttp(() => ({ status: 200, data: { token, user_display_name: 'Ann' } }));
    answers.push({ username: 'ann', password: 'pw' });
    await testJwtLogin('https://s.test/wp-json/jwt-auth/v1/token');
    expect(out.join('\n')).toContain('JWT Login successful');
    expect(out.join('\n')).not.toContain('payload-that-should-stay-secret');
  });

  test('warns about plain http and reports failures', async () => {
    mockHttp(() => ({ status: 403, data: { message: '<strong>Error:</strong> bad' } }));
    answers.push({ username: 'ann', password: 'pw' });
    await testJwtLogin('http://s.test/wp-json/jwt-auth/v1/token');
    expect(out.join('\n')).toMatch(/unencrypted/);
    expect(out.join('\n')).toMatch(/Error: bad/);
    expect(process.exitCode).toBe(1);
  });
});
