/** One result of `/wp/v2/search`. */
export interface WpSearchResult {
  id: number | string;
  /** Plain text title (WordPress sends it unescaped HTML-entity text). */
  title: string;
  url: string;
  /** `post`, `term` or `post-format`. */
  type: string;
  /** The post type or taxonomy, e.g. `post`, `page`, `category`. */
  subtype: string;
  /** Present with `_embed`: the full post or term. */
  _embedded?: { self?: Array<Record<string, unknown>> };
  [key: string]: unknown;
}
