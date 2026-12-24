const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  laquo: '\u00ab',
  raquo: '\u00bb',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
};

const fromCodePoint = (code: number): string | undefined =>
  Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
    ? String.fromCodePoint(code)
    : undefined;

/**
 * Decodes HTML entities (`&amp;`, `&#8217;`, `&#x2019;` \u2026) into plain text, e.g. for titles
 * WordPress returns as HTML. The result is text: render it as text, never as HTML.
 */
export const decodeEntities = (text: string): string => {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const amp = text.indexOf('&', i);
    if (amp === -1) {
      out += text.slice(i);
      break;
    }
    out += text.slice(i, amp);
    // Entities are short: looking no further keeps this linear for text full of `&`.
    const length = text.slice(amp + 1, amp + 13).indexOf(';');
    const semi = amp + 1 + length;
    if (length === -1) {
      out += '&';
      i = amp + 1;
      continue;
    }
    const name = text.slice(amp + 1, semi);
    let decoded: string | undefined;
    if (name[0] === '#') {
      const hex = name[1] === 'x' || name[1] === 'X';
      const digits = name.slice(hex ? 2 : 1);
      if (digits && /^[0-9a-f]+$/i.test(digits) && (hex || /^\d+$/.test(digits))) {
        decoded = fromCodePoint(parseInt(digits, hex ? 16 : 10));
      }
    } else {
      decoded = NAMED_ENTITIES[name];
    }
    if (decoded === undefined) {
      out += '&';
      i = amp + 1;
    } else {
      out += decoded;
      i = semi + 1;
    }
  }
  return out;
};
