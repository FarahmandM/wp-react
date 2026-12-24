import DOMPurify, { type DOMPurify as DOMPurifyInstance, type WindowLike } from 'dompurify';
import { isBrowser } from '@utils/env';

export interface SanitizerOptions {
  /**
   * Hosts allowed as `<iframe src>` (exact match, https only). Iframes from any other host are
   * removed. Pass `[]` to drop all iframes.
   */
  allowedIframeHosts?: string[];
  /**
   * A DOM `window` to sanitize with outside the browser (e.g. `new JSDOM('').window` during SSR).
   * Without one, server-side output is escaped as plain text instead of rendered as HTML.
   */
  window?: WindowLike;
}

export const DEFAULT_IFRAME_HOSTS = [
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
];

/** Sandbox flags forced on every embedded iframe. */
const IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups';

const SAME_WINDOW_TARGETS = new Set(['_self', '_parent', '_top']);

let allowedIframeHosts = new Set(DEFAULT_IFRAME_HOSTS);
let customWindow: WindowLike | undefined;
let purifier: DOMPurifyInstance | null = null;

/** Configure `sanitizeHtml` (iframe host allowlist, SSR window). */
export function configureSanitizer(options: SanitizerOptions): void {
  if (options.allowedIframeHosts) {
    allowedIframeHosts = new Set(options.allowedIframeHosts.map((h) => h.toLowerCase()));
  }
  if (options.window) {
    customWindow = options.window;
    purifier = null;
  }
}

const isAllowedIframeSrc = (src: string | null): boolean => {
  if (!src) return false;
  try {
    const url = new URL(src);
    return url.protocol === 'https:' && allowedIframeHosts.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
};

/**
 * A private DOMPurify instance, so our hooks never affect the application's own DOMPurify.
 */
const getPurifier = (): DOMPurifyInstance | null => {
  if (purifier) return purifier;
  const win = customWindow ?? (isBrowser ? (window as unknown as WindowLike) : undefined);
  if (!win) return null;

  const instance = DOMPurify(win);
  if (!instance.isSupported) return null;

  instance.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName === 'iframe' && !isAllowedIframeSrc((node as Element).getAttribute('src'))) {
      node.parentNode?.removeChild(node);
    }
  });
  instance.addHook('afterSanitizeAttributes', (node) => {
    const el = node as Element;
    if (el.tagName === 'IFRAME') {
      el.setAttribute('sandbox', IFRAME_SANDBOX);
      el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      el.setAttribute('loading', 'lazy');
    }
    // Any other target (`_blank` in any case, or a window name) opens a new window.
    const target = el.getAttribute('target')?.toLowerCase();
    if (target && !SAME_WINDOW_TARGETS.has(target)) {
      el.setAttribute('rel', 'noopener noreferrer');
    }
  });

  purifier = instance;
  return purifier;
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Sanitize an HTML string to prevent XSS attacks.
 *
 * - Scripts, styles, event handlers and `javascript:` URLs are removed.
 * - `<iframe>` is kept only for allowlisted https hosts and is always sandboxed.
 * - Where no DOM is available (SSR without `configureSanitizer({ window })`) the input is
 *   HTML-escaped, never returned unsanitized.
 *
 * @returns HTML safe for `dangerouslySetInnerHTML`.
 */
export function sanitizeHtml(dirtyHtml: string | null | undefined): string {
  if (!dirtyHtml) return '';
  const instance = getPurifier();
  if (!instance) return escapeHtml(dirtyHtml);

  return instance.sanitize(dirtyHtml, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['allowfullscreen', 'frameborder', 'scrolling', 'target'],
    FORBID_TAGS: ['style', 'link', 'object', 'embed', 'base', 'meta'],
    FORBID_ATTR: ['srcdoc', 'formaction'],
  });
}

const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Returns `url` if it is safe to use as a link or image source (http, https, mailto, tel or a
 * relative URL), else `undefined`. Blocks `javascript:`, `data:`, `vbscript:` and similar.
 */
export function safeUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  // Browsers ignore control characters and whitespace inside the scheme.
  // eslint-disable-next-line no-control-regex
  const trimmed = url.replace(/[\u0000-\u001F\u007F\s]+/g, '');
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed, 'https://relative.invalid/');
    return SAFE_URL_PROTOCOLS.has(parsed.protocol) ? url.trim() : undefined;
  } catch {
    return undefined;
  }
}
