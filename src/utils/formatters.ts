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
 */
export const toPlainText = (html: string): string =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .trim();
