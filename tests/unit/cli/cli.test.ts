/**
 * @jest-environment node
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  maskToken,
  printable,
  updateEnvContent,
  validateEnvFileName,
  validateHttpUrl,
  validateTtl,
  writeEnvFile,
} from '../../../src/cli/shared';
import { buildAuthorizeUrl, createPkcePair } from '../../../src/cli/oauth';

describe('updateEnvContent', () => {
  test('keeps other variables and comments, replaces in place, appends new keys', () => {
    const before = [
      '# my app',
      'DATABASE_URL=postgres://x',
      'REACT_APP_WP_REST_URL="https://old.test/wp-json"',
      'SECRET_KEY=abc',
      '',
    ].join('\n');
    const after = updateEnvContent(before, {
      REACT_APP_WP_REST_URL: 'https://new.test/wp-json',
      REACT_APP_CACHE_TTL: '1000',
    });
    expect(after).toBe(
      [
        '# my app',
        'DATABASE_URL=postgres://x',
        'REACT_APP_WP_REST_URL="https://new.test/wp-json"',
        'SECRET_KEY=abc',
        'REACT_APP_CACHE_TTL="1000"',
        '',
      ].join('\n')
    );
  });

  test('rejects values that could break out of quotes', () => {
    expect(() => updateEnvContent('', { A: 'x"\nEVIL=1' })).toThrow();
    expect(() => updateEnvContent('', { A: 'x\\' })).toThrow();
  });

  test('writeEnvFile creates new files with 0600 permissions', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wp-react-'));
    const file = path.join(dir, '.env');
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    writeEnvFile(file, { REACT_APP_X: 'y' });
    log.mockRestore();
    expect(fs.readFileSync(file, 'utf-8')).toBe('REACT_APP_X="y"\n');
    if (process.platform !== 'win32') expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    fs.rmSync(dir, { recursive: true });
  });
});

describe('validators', () => {
  test('validateHttpUrl', () => {
    expect(validateHttpUrl('https://a.test/wp-json')).toBe(true);
    expect(validateHttpUrl('ftp://a.test')).not.toBe(true);
    expect(validateHttpUrl('not a url')).not.toBe(true);
    expect(validateHttpUrl('https://a.test/"x')).not.toBe(true);
  });

  test('validateEnvFileName only allows .env files in the current directory', () => {
    expect(validateEnvFileName('.env')).toBe(true);
    expect(validateEnvFileName('.env.production')).toBe(true);
    expect(validateEnvFileName('../.env')).not.toBe(true);
    expect(validateEnvFileName('/etc/passwd')).not.toBe(true);
    expect(validateEnvFileName('.bashrc')).not.toBe(true);
  });

  test('validateTtl', () => {
    expect(validateTtl('300000')).toBe(true);
    expect(validateTtl('5 minutes')).not.toBe(true);
  });
});

test('maskToken never reveals the full token', () => {
  const token = 'eyJhbGciOiJIUzI1NiJ9.payload.signature';
  const masked = maskToken(token);
  expect(masked).not.toContain('payload');
  expect(masked).toContain(`${token.length} chars`);
  expect(maskToken('short')).toBe('****');
  expect(maskToken(undefined)).toBe('(none)');
});

describe('OAuth', () => {
  test('PKCE uses S256: challenge = base64url(sha256(verifier))', () => {
    const { verifier, challenge } = createPkcePair();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const expected = crypto
      .createHash('sha256')
      .update(verifier)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    expect(challenge).toBe(expected);
    expect(challenge).not.toBe(verifier);
  });

  test('authorize URL is encoded and includes state and S256', () => {
    const url = new URL(
      buildAuthorizeUrl('https://auth.test/authorize?existing=1', {
        clientId: 'id&evil=1',
        redirectUri: 'http://127.0.0.1:5678/callback',
        challenge: 'abc',
        state: 'st',
      })
    );
    expect(url.searchParams.get('existing')).toBe('1');
    expect(url.searchParams.get('client_id')).toBe('id&evil=1');
    expect(url.searchParams.get('evil')).toBeNull();
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBe('st');
  });
});

test('printable removes terminal control sequences from server text', () => {
  expect(printable('\u001b[2J\u001b]0;x\u0007Ann\r\n\u009b31m سلام')).toBe('[2J]0;xAnn31m سلام');
  expect(printable(undefined)).toBe('undefined');
});
