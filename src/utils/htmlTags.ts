import { decodeEntities } from './entities';

export const isSpace = (ch: string | undefined) =>
  ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === '\f';

/**
 * Reads the attributes of a tag starting after its name, in one pass.
 * Returns the attributes and the index just past the closing `>`.
 */
export const readAttributes = (html: string, start: number) => {
  const attrs: Record<string, string> = {};
  let i = start;
  while (i < html.length) {
    while (isSpace(html[i]) || html[i] === '/') i++;
    if (i >= html.length) break;
    if (html[i] === '>') return { attrs, end: i + 1 };
    let name = '';
    while (i < html.length && !isSpace(html[i]) && !'=>/'.includes(html[i])) name += html[i++];
    while (isSpace(html[i])) i++;
    let value = '';
    if (html[i] === '=') {
      i++;
      while (isSpace(html[i])) i++;
      const quote = html[i];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, i + 1);
        const stop = close === -1 ? html.length : close;
        value = html.slice(i + 1, stop);
        i = stop + 1;
      } else {
        while (i < html.length && !isSpace(html[i]) && html[i] !== '>') value += html[i++];
      }
    }
    if (name) attrs[name.toLowerCase()] = decodeEntities(value);
  }
  return { attrs, end: html.length };
};

export const readTagName = (html: string, start: number) => {
  let i = start;
  let name = '';
  while (i < html.length && /[a-z0-9]/i.test(html[i])) name += html[i++];
  return { name: name.toLowerCase(), end: i };
};
