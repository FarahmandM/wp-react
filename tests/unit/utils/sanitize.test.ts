import { configureSanitizer, DEFAULT_IFRAME_HOSTS, safeUrl, sanitizeHtml } from '@utils/sanitize';

afterEach(() => configureSanitizer({ allowedIframeHosts: DEFAULT_IFRAME_HOSTS }));

describe('sanitizeHtml', () => {
  test.each([
    ['<img src=x onerror="alert(1)">', /onerror/],
    ['<script>alert(1)</script><p>ok</p>', /script/],
    ['<a href="javascript:alert(1)">x</a>', /javascript:/],
    ['<svg><animate onbegin="alert(1)"/></svg>', /onbegin/],
    ['<style>body{display:none}</style>', /<style/],
    ['<base href="https://evil.test/">', /<base/],
    ['<object data="https://evil.test/x.swf"></object>', /<object/],
    ['<button formaction="https://evil.test">x</button>', /formaction/],
  ])('removes dangerous markup: %s', (input, forbidden) => {
    expect(sanitizeHtml(input)).not.toMatch(forbidden);
  });

  test('keeps normal content and inline styles', () => {
    const html = '<p style="color:red"><strong>Hi</strong> <a href="/x">link</a></p>';
    expect(sanitizeHtml(html)).toBe(html);
  });

  test('keeps allowlisted iframes and forces a sandbox', () => {
    const out = sanitizeHtml(
      '<iframe src="https://www.youtube.com/embed/abc" allow="camera; microphone" sandbox="allow-top-navigation allow-scripts" allowfullscreen></iframe>'
    );
    const iframe = new DOMParser().parseFromString(out, 'text/html').querySelector('iframe')!;
    expect(iframe).not.toBeNull();
    expect(iframe.getAttribute('sandbox')).toBe(
      'allow-scripts allow-same-origin allow-presentation allow-popups'
    );
    expect(iframe.hasAttribute('allow')).toBe(false);
    expect(iframe.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
  });

  test.each([
    'https://evil.test/phish',
    'http://www.youtube.com/embed/abc',
    'https://www.youtube.com.evil.test/embed',
    'javascript:alert(1)',
  ])('removes iframes from non-allowlisted sources: %s', (src) => {
    expect(sanitizeHtml(`<iframe src="${src}"></iframe>`)).not.toContain('<iframe');
  });

  test('removes srcdoc iframes', () => {
    expect(sanitizeHtml('<iframe srcdoc="<script>alert(1)</script>"></iframe>')).not.toContain(
      'srcdoc'
    );
  });

  test('host allowlist is configurable', () => {
    configureSanitizer({ allowedIframeHosts: ['embed.example.com'] });
    expect(sanitizeHtml('<iframe src="https://embed.example.com/x"></iframe>')).toContain(
      '<iframe'
    );
    expect(sanitizeHtml('<iframe src="https://www.youtube.com/embed/x"></iframe>')).not.toContain(
      '<iframe'
    );
  });

  test('adds rel=noopener to target=_blank links', () => {
    expect(sanitizeHtml('<a href="https://x.test" target="_blank">x</a>')).toContain(
      'rel="noopener noreferrer"'
    );
  });

  test('handles empty input', () => {
    expect(sanitizeHtml('')).toBe('');
    expect(sanitizeHtml(undefined)).toBe('');
  });

  test('does not modify the global DOMPurify instance', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const DOMPurify = require('dompurify');
    expect(
      DOMPurify.sanitize('<iframe src="https://evil.test"></iframe>', { ADD_TAGS: ['iframe'] })
    ).toContain('<iframe');
  });
});

describe('safeUrl', () => {
  test.each([
    'https://example.com/a',
    'http://example.com',
    '/relative/path',
    '#anchor',
    'mailto:a@b.test',
    'tel:+123',
  ])('allows %s', (url) => expect(safeUrl(url)).toBe(url));

  test.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    '',
    undefined,
  ])('blocks %p', (url) => expect(safeUrl(url as any)).toBeUndefined());
});
