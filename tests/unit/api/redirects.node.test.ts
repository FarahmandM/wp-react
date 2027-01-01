/**
 * @jest-environment node
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { WpGraphQLClient } from '@api/WpGraphQLClient';
import { WpRestClient } from '@api/WpRestClient';

const listen = (handler: http.RequestListener) =>
  new Promise<http.Server>((resolve) => {
    const server = http.createServer(handler).listen(0, '127.0.0.1', () => resolve(server));
  });
const urlOf = (server: http.Server) => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

let target: http.Server;
let site: http.Server;
let received: http.IncomingHttpHeaders;

beforeEach(async () => {
  target = await listen((req, res) => {
    received = req.headers;
    res.setHeader('Content-Type', 'application/json').end('[]');
  });
  site = await listen((req, res) => {
    if (req.url === '/wp-json/new') {
      received = req.headers;
      res.setHeader('Content-Type', 'application/json').end('[]');
    } else {
      const location = req.url === '/wp-json/same' ? '/wp-json/new' : `${urlOf(target)}/x`;
      res.writeHead(302, { Location: location }).end();
    }
  });
});
afterEach(() => {
  target.close();
  site.close();
});

const client = (trustedOrigins?: string[]) =>
  new WpRestClient({
    baseURL: `${urlOf(site)}/wp-json`,
    headers: { 'X-Api-Key': 'secret' },
    applicationPassword: { username: 'a', password: 'b' },
    trustedOrigins,
  });

test('a redirect to another origin does not get configured headers or credentials', async () => {
  await client().get('/other');
  expect(received['x-api-key']).toBeUndefined();
  expect(received.authorization).toBeUndefined();
  expect(received.accept).toBeDefined();
});

test('a redirect on the same site or to a trusted origin keeps configured headers', async () => {
  await client().get('/same');
  expect(received['x-api-key']).toBe('secret');
  received = {};
  await client([urlOf(target)]).get('/other');
  expect(received['x-api-key']).toBe('secret');
});

describe('GraphQL', () => {
  let endpoint: http.Server;
  let other: http.Server;
  let hits: Array<{
    server: string;
    method?: string;
    headers: http.IncomingHttpHeaders;
    body: string;
  }>;

  const graphqlServer = (name: string, redirectTo: (url: string) => [number, string] | undefined) =>
    listen((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        hits.push({ server: name, method: req.method, headers: req.headers, body });
        const redirect = redirectTo(req.url ?? '');
        if (redirect) res.writeHead(redirect[0], { Location: redirect[1] }).end();
        else res.setHeader('Content-Type', 'application/json').end('{"data":{"ok":true}}');
      });
    });

  beforeEach(async () => {
    hits = [];
    other = await graphqlServer('other', () => undefined);
    endpoint = await graphqlServer('site', (url) => {
      if (url === '/away') return [308, `${urlOf(other)}/graphql`];
      if (url === '/slash') return [308, '/slash/'];
      if (url === '/loop') return [308, '/loop'];
      return undefined;
    });
  });
  afterEach(() => {
    endpoint.close();
    other.close();
  });

  const graphql = (path: string) =>
    new WpGraphQLClient({
      endpoint: urlOf(endpoint) + path,
      headers: { 'X-Api-Key': 'secret' },
      applicationPassword: { username: 'a', password: 'b' },
    });

  test('a redirect to another origin gets no configured headers or credentials', async () => {
    await expect(graphql('/away').request('{ ok }')).resolves.toEqual({ ok: true });
    const last = hits[hits.length - 1];
    expect(last.server).toBe('other');
    expect(last.headers['x-api-key']).toBeUndefined();
    expect(last.headers.authorization).toBeUndefined();
    expect(last.body).toContain('{ ok }');
  });

  test('a redirect on the same site keeps them', async () => {
    await expect(graphql('/slash').request('{ ok }')).resolves.toEqual({ ok: true });
    const last = hits[hits.length - 1];
    expect(last.headers['x-api-key']).toBe('secret');
    expect(last.headers.authorization).toMatch(/^Basic /);
    expect(last.method).toBe('POST');
  });

  test('endless redirects fail', async () => {
    await expect(graphql('/loop').request('{ ok }')).rejects.toThrow('too many redirects');
    expect(hits.length).toBeLessThan(10);
  });
});
