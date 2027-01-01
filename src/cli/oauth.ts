import http from 'node:http';
import crypto from 'node:crypto';
import axios from 'axios';
import { ask, maskToken, printable, validateHttpUrl, warnIfInsecure } from './shared';

const PORT = 5678;
const HOST = '127.0.0.1';
const TIMEOUT_MS = 5 * 60 * 1000;

const base64Url = (buf: Buffer) =>
  buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** PKCE (RFC 7636) verifier and S256 challenge. */
export function createPkcePair() {
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function buildAuthorizeUrl(
  authUrl: string,
  params: { clientId: string; redirectUri: string; challenge: string; state: string }
): string {
  const url = new URL(authUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('code_challenge', params.challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', params.state);
  return url.toString();
}

const safeEqual = (a: string, b: string) => {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
};

const page = (message: string) =>
  `<!doctype html><meta charset="utf-8"><title>wp-react CLI</title><p>${message}</p>`;

export async function startOAuthFlow(): Promise<void> {
  const redirectUri = `http://${HOST}:${PORT}/callback`;

  const { authUrl, tokenUrl, clientId } = await ask<{
    authUrl: string;
    tokenUrl: string;
    clientId: string;
  }>([
    {
      type: 'input',
      name: 'authUrl',
      message: 'OAuth Authorization URL:',
      validate: validateHttpUrl,
    },
    {
      type: 'input',
      name: 'tokenUrl',
      message: 'OAuth Token Exchange URL:',
      validate: validateHttpUrl,
    },
    {
      type: 'input',
      name: 'clientId',
      message: 'OAuth Client ID:',
      validate: (v: string) => (v.trim() ? true : 'Client ID is required.'),
    },
  ]);
  warnIfInsecure(tokenUrl);

  const { verifier, challenge } = createPkcePair();
  const state = base64Url(crypto.randomBytes(24));
  const fullAuthUrl = buildAuthorizeUrl(authUrl, {
    clientId: clientId.trim(),
    redirectUri,
    challenge,
    state,
  });

  await new Promise<void>((resolve) => {
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      server.close();
      resolve();
    };

    const server = http.createServer(async (req, res) => {
      let url: URL | null = null;
      try {
        url = new URL(req.url || '/', redirectUri);
      } catch {
        // e.g. `GET //`: any page or program on this computer can send it.
      }
      if (!url || req.method !== 'GET' || url.pathname !== '/callback') {
        res.writeHead(404).end();
        return;
      }

      const send = (status: number, message: string) => {
        res.writeHead(status, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'",
        });
        res.end(page(message));
      };

      const returnedState = url.searchParams.get('state') || '';
      if (!safeEqual(returnedState, state)) {
        // Not our flow (or a forged request): reject and keep waiting for the real callback.
        send(400, 'Invalid state. Close this window and try again.');
        return;
      }

      const oauthError = url.searchParams.get('error');
      const code = url.searchParams.get('code');
      if (oauthError || !code) {
        send(400, 'Authorization was not granted. You can close this window.');
        console.error(`❌ Authorization failed: ${printable(oauthError || 'no code returned')}`);
        finish();
        return;
      }

      try {
        const body = new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          client_id: clientId.trim(),
          code_verifier: verifier,
        });
        const tokenRes = await axios.post(tokenUrl, body.toString(), {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 15000,
        });
        send(200, '✅ Authentication successful. You can close this window.');
        console.log('✅ OAuth login successful');
        console.log('Access token:', printable(maskToken(tokenRes.data?.access_token)));
      } catch (err: any) {
        send(502, 'Token exchange failed. See the terminal for details.');
        console.error(
          '❌ Token exchange failed:',
          printable(err.response?.data?.error || err.message)
        );
      }
      finish();
    });

    const timer = setTimeout(() => {
      console.error('❌ Timed out waiting for the OAuth callback.');
      finish();
    }, TIMEOUT_MS);

    server.on('error', (err: NodeJS.ErrnoException) => {
      console.error(
        err.code === 'EADDRINUSE'
          ? `❌ Port ${PORT} is already in use.`
          : `❌ Callback server error: ${err.message}`
      );
      finish();
    });

    // Loopback only: nothing else on the network can reach the callback.
    server.listen(PORT, HOST, async () => {
      console.log(`🌐 Opening OAuth flow in your browser (redirect URI: ${redirectUri})`);
      try {
        const { default: open } = await import('open');
        await open(fullAuthUrl);
      } catch {
        console.log(`Open this URL to continue:\n${fullAuthUrl}`);
      }
    });
  });
}
