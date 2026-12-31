/** What a WordPress preview link carries: which post, and proof that an editor opened it. */
export interface PreviewParams {
  id: number;
  token: string;
}

/** Query string, `URLSearchParams` (also Next.js's `useSearchParams()`), or an object of params. */
export type PreviewSource =
  string | { get(name: string): string | null } | Record<string, unknown> | null | undefined;

const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value);

/**
 * Reads `id` and `token` from the URL of your preview page. Returns `null` if they are missing or
 * malformed (render your 404 then). WordPress decides whether the token is valid.
 */
export const getPreviewParams = (source: PreviewSource): PreviewParams | null => {
  if (!source) return null;
  const params = typeof source === 'string' ? new URLSearchParams(source) : source;
  const read = (name: string): unknown =>
    typeof params.get === 'function'
      ? (params as { get(name: string): string | null }).get(name)
      : first((params as Record<string, unknown>)[name]);

  const id = String(read('id') ?? '');
  const token = read('token');
  if (!/^[1-9]\d{0,14}$/.test(id) || typeof token !== 'string' || !/^[\w.-]{1,512}$/.test(token)) {
    return null;
  }
  return { id: Number(id), token };
};
