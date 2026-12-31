/**
 * @jest-environment node
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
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
