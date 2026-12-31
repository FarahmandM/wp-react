/** A published item that was added, changed or removed in WordPress. */
export interface WpContentChange {
  /** `unpublish` also covers moving to the trash, deleting and switching back to draft. */
  action: 'publish' | 'update' | 'unpublish';
  id: number;
  /** `post`, `page`, or a custom post type. */
  postType: string;
  /** Decoded: `سلام`, where WordPress's `post.slug` is `%d8%b3…`. Next.js needs it this way. */
  slug: string;
  /** Path of the permalink in WordPress, decoded, e.g. `/2027/01/hello/`. */
  path: string;
  /** The former slug, if it changed: that page has to disappear. */
  oldSlug?: string;
  /** The former path, if it changed. */
  oldPath?: string;
}

export interface RevalidateHandlerOptions {
  /** The secret from the WordPress snippet. Keep it in a server-only environment variable. */
  secret: string | undefined;
  /** Called for each change, e.g. to call Next.js's `revalidatePath()`. */
  onChange: (change: WpContentChange) => void | Promise<void>;
}

const MAX_AGE_SECONDS = 5 * 60;
const MAX_BODY = 1024 * 1024;

const hexToBytes = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (byte) => parseInt(byte, 16));

const verify = async (secret: string, message: string, signature: string): Promise<boolean> => {
  if (!/^[a-f0-9]{64}$/.test(signature)) return false;
  const encoder = new TextEncoder();
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), algorithm, false, [
    'verify',
  ]);
  // Compares in constant time.
  return crypto.subtle.verify('HMAC', key, hexToBytes(signature), encoder.encode(message));
};

/** The body as text, or null as soon as it is too long: `content-length` can be missing or wrong. */
const readBody = async (request: Request): Promise<string | null> => {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY) {
      void reader.cancel().catch(() => undefined);
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
};

const isText = (value: unknown): value is string => typeof value === 'string';

const decode = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

const toChange = (value: unknown): WpContentChange | null => {
  const e = (value ?? {}) as Record<string, unknown>;
  if (!['publish', 'update', 'unpublish'].includes(e.action as string)) return null;
  if (!Number.isSafeInteger(e.id) || ![e.postType, e.slug, e.path].every(isText)) return null;
  return {
    action: e.action as WpContentChange['action'],
    id: e.id as number,
    postType: e.postType as string,
    slug: decode(e.slug as string),
    path: decode(e.path as string),
    ...(isText(e.oldSlug) ? { oldSlug: decode(e.oldSlug) } : {}),
    ...(isText(e.oldPath) ? { oldPath: decode(e.oldPath) } : {}),
  };
};

/**
 * Handles the message WordPress sends when published content changes, so cached pages can be
 * refreshed at once. Works wherever routes get a `Request` and return a `Response` (Next.js,
 * Remix, Astro…). Messages without a valid, recent signature are refused. WordPress needs the
 * snippet from the docs: https://wp-react.js.org/docs/instant-updates
 */
export const createRevalidateHandler =
  ({ secret, onChange }: RevalidateHandlerOptions) =>
  async (request: Request): Promise<Response> => {
    const reply = (status: number, message: string) => Response.json({ message }, { status });

    if (!secret) {
      console.error('wp-react: createRevalidateHandler needs a secret; the message was refused.');
      return reply(500, 'Not configured');
    }
    const timestamp = request.headers.get('x-wp-react-timestamp') ?? '';
    const signature = request.headers.get('x-wp-react-signature') ?? '';
    if (
      !/^\d{1,12}$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_AGE_SECONDS ||
      Number(request.headers.get('content-length') ?? 0) > MAX_BODY
    ) {
      return reply(401, 'Invalid or old signature');
    }
    const body = await readBody(request);
    if (body === null || !(await verify(secret, `${timestamp}.${body}`, signature))) {
      return reply(401, 'Invalid or old signature');
    }

    let changes: Array<WpContentChange | null>;
    try {
      changes = (JSON.parse(body) as { changes: unknown[] }).changes.map(toChange);
    } catch {
      return reply(400, 'Malformed message');
    }
    if (changes.includes(null)) return reply(400, 'Malformed message');

    try {
      for (const change of changes) await onChange(change!);
    } catch (error) {
      console.error('wp-react: onChange failed', error);
      return reply(500, 'onChange failed');
    }
    return reply(200, `${changes.length} change(s) handled`);
  };
