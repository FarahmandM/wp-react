/**
 * @jest-environment node
 */
import { sanitizeHtml } from '@utils/sanitize';

test('without a DOM (SSR) the input is escaped, never returned raw', () => {
  const out = sanitizeHtml('<img src=x onerror="alert(1)"><b>hi</b>');
  expect(out).not.toContain('<img');
  expect(out).toBe('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&lt;b&gt;hi&lt;/b&gt;');
});
