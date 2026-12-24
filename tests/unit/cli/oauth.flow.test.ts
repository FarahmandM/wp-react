/**
 * @jest-environment node
 */
import http from 'node:http';
import { mockHttp, requests } from '../../http';

const openMock = jest.fn();
jest.mock('open', () => ({ __esModule: true, default: (url: string) => openMock(url) }), {
  virtual: true,
});
jest.mock('../../../src/cli/shared', () => ({
  ...jest.requireActual('../../../src/cli/shared'),
  ask: jest.fn(async () => ({
    authUrl: 'https://auth.test/authorize',
    tokenUrl: 'https://auth.test/token',
    clientId: 'client-1',
  })),
}));

import { startOAuthFlow } from '../../../src/cli/oauth';

const waitForOpen = async (): Promise<URL> => {
  for (let i = 0; i < 100 && !openMock.mock.calls.length; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  return new URL(openMock.mock.calls[0][0]);
};

test('callback rejects a wrong state, then exchanges the code with the PKCE verifier', async () => {
  const logs: string[] = [];
  const log = jest.spyOn(console, 'log').mockImplementation((...a) => void logs.push(a.join(' ')));
  const err = jest.spyOn(console, 'error').mockImplementation(() => {});
  const token = 'access-token-that-must-not-be-printed-in-full';
  mockHttp(() => ({ status: 200, data: { access_token: token } }));

  const flow = startOAuthFlow();
  const authorize = await waitForOpen();
  const state = authorize.searchParams.get('state')!;
  const redirect = authorize.searchParams.get('redirect_uri')!;
  expect(redirect).toBe('http://127.0.0.1:5678/callback');
  expect(authorize.searchParams.get('code_challenge_method')).toBe('S256');

  // Forged callback: rejected, nothing exchanged, server keeps waiting.
  const forged = await fetch(`${redirect}?code=attacker&state=wrong`);
  expect(forged.status).toBe(400);
  expect(requests).toHaveLength(0);

  // A request line that is not a valid URL must not crash the CLI.
  const malformed = await new Promise<number | undefined>((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port: 5678, path: '//' }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
      .on('error', reject);
  });
  expect(malformed).toBe(404);

  const ok = await fetch(`${redirect}?code=real-code&state=${encodeURIComponent(state)}`);
  expect(ok.status).toBe(200);
  expect(ok.headers.get('content-security-policy')).toBe("default-src 'none'");
  await flow;

  expect(requests).toHaveLength(1);
  expect(requests[0].headers['Content-Type']).toBe('application/x-www-form-urlencoded');
  const body = new URLSearchParams(requests[0].data);
  expect(body.get('code')).toBe('real-code');
  expect(body.get('grant_type')).toBe('authorization_code');
  expect(body.get('code_verifier')).toMatch(/^[A-Za-z0-9_-]{43}$/);

  expect(logs.join('\n')).not.toContain(token);
  log.mockRestore();
  err.mockRestore();
});
