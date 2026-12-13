export const formatDate = (dateString: string, locale?: string): string => {
  const date = new Date(dateString);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(locale);
};

export const truncate = (str: string, length: number): string => {
  return str.length > length ? `${str.substring(0, length)}...` : str;
};

/**
 * Turns a server message that may contain HTML (WordPress errors often include
 * `<strong>Error:</strong>`) into plain text. The result never contains `<` or `>`.
 * Use it for display as text only; to render HTML use `sanitizeHtml`.
 *
 * A single linear pass (no regex), so it cannot be slowed down by crafted input.
 */
export const toPlainText = (html: string): string => {
  let out = '';
  let i = 0;
  while (i < html.length) {
    const ch = html[i];
    if (ch === '<') {
      const close = html.indexOf('>', i + 1);
      if (close === -1) {
        // No tag can close after this point: keep the text, drop the brackets.
        for (let j = i + 1; j < html.length; j++) {
          if (html[j] !== '<' && html[j] !== '>') out += html[j];
        }
        break;
      }
      i = close + 1; // skip the whole tag
      continue;
    }
    if (ch !== '>') out += ch;
    i++;
  }
  return out.trim();
};
