/**
 * @jest-environment node
 */
import { createHmac } from 'node:crypto';
import { createRevalidateHandler } from '@utils/revalidate';

const SECRET = 'test-secret';
const CHANGE = { action: 'update', id: 5, postType: 'post', slug: 'hello', path: '/hello/' };
const now = () => Math.floor(Date.now() / 1000);

const message = (body: string, { secret = SECRET, time = now(), sent = body } = {}) =>
  new Request('https://site.test/api/revalidate', {
    method: 'POST',
    body: sent,
    headers: {
      'x-wp-react-timestamp': String(time),
      'x-wp-react-signature': createHmac('sha256', secret).update(`${time}.${body}`).digest('hex'),
    },
  });
const json = (...changes: unknown[]) => JSON.stringify({ changes });

let errorSpy: jest.SpyInstance;
beforeEach(() => (errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})));
afterEach(() => errorSpy.mockRestore());

test('calls onChange for every change of a signed message', async () => {
  const onChange = jest.fn();
  const renamed = { ...CHANGE, id: 6, oldSlug: 'old', oldPath: '/old/' };
  const handler = createRevalidateHandler({ secret: SECRET, onChange });
  const response = await handler(message(json({ ...CHANGE, extra: 1 }, renamed)));
  expect(response.status).toBe(200);
  expect(onChange.mock.calls).toEqual([[CHANGE], [renamed]]);
});

test('decodes slugs and paths, as revalidatePath() needs them', async () => {
  const onChange = jest.fn();
  const slug = '%d8%b3%d9%84%d8%a7%d9%85';
  const change = { ...CHANGE, slug, path: `/${slug}/`, oldSlug: '100%', oldPath: `/a/${slug}/` };
  await createRevalidateHandler({ secret: SECRET, onChange })(message(json(change)));
  expect(onChange).toHaveBeenCalledWith({
    ...CHANGE,
    slug: 'سلام',
    path: '/سلام/',
    oldSlug: '100%',
    oldPath: '/a/سلام/',
  });
});

test.each([
  ['another secret', () => message(json(CHANGE), { secret: 'other' })],
  ['a changed body', () => message(json(CHANGE), { sent: json({ ...CHANGE, slug: 'x' }) })],
  ['an old message', () => message(json(CHANGE), { time: now() - 301 })],
  ['a message from the future', () => message(json(CHANGE), { time: now() + 301 })],
  ['no signature', () => new Request('https://site.test/', { method: 'POST', body: '{}' })],
])('refuses %s', async (_, request) => {
  const onChange = jest.fn();
  const response = await createRevalidateHandler({ secret: SECRET, onChange })(request());
  expect(response.status).toBe(401);
  expect(onChange).not.toHaveBeenCalled();
});

test.each([undefined, ''])('refuses everything without a secret (%p)', async (secret) => {
  const onChange = jest.fn();
  const request = message(json(CHANGE), { secret: 'x' });
  expect((await createRevalidateHandler({ secret, onChange })(request)).status).toBe(500);
  expect(onChange).not.toHaveBeenCalled();
});

test.each([
  'nope',
  '{}',
  json({ ...CHANGE, action: 'drop' }),
  json({ ...CHANGE, id: '5' }),
  json(null),
])('refuses the malformed message %s', async (body) => {
  const onChange = jest.fn();
  const response = await createRevalidateHandler({ secret: SECRET, onChange })(message(body));
  expect(response.status).toBe(400);
  expect(onChange).not.toHaveBeenCalled();
});

test('reports a failing onChange, so WordPress logs it', async () => {
  const onChange = () => Promise.reject(new Error('boom'));
  const response = await createRevalidateHandler({ secret: SECRET, onChange })(
    message(json(CHANGE))
  );
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('boom');
});

test('stops reading a body that is too long, even without a content-length', async () => {
  let sent = 0;
  const body = new ReadableStream({
    pull: (controller) => {
      if (++sent > 50) return controller.close();
      controller.enqueue(new Uint8Array(1024 * 1024));
    },
  });
  const request = new Request('https://site.test/', {
    method: 'POST',
    body,
    duplex: 'half',
    headers: { 'x-wp-react-timestamp': String(now()), 'x-wp-react-signature': '0'.repeat(64) },
  } as RequestInit);
  const handler = createRevalidateHandler({ secret: SECRET, onChange: jest.fn() });
  expect((await handler(request)).status).toBe(401);
  expect(sent).toBeLessThan(5);
});

test('reads letters that are split between two chunks', async () => {
  const onChange = jest.fn();
  const signed = message(json({ ...CHANGE, slug: 'سلام' }));
  const bytes = new Uint8Array(await signed.clone().arrayBuffer());
  const body = new ReadableStream({
    start: (controller) => {
      bytes.forEach((byte) => controller.enqueue(new Uint8Array([byte])));
      controller.close();
    },
  });
  const init = { method: 'POST', body, duplex: 'half', headers: signed.headers } as RequestInit;
  const handler = createRevalidateHandler({ secret: SECRET, onChange });
  expect((await handler(new Request('https://site.test/', init))).status).toBe(200);
  expect(onChange).toHaveBeenCalledWith({ ...CHANGE, slug: 'سلام' });
});
