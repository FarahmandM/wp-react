/** One result of `/wp/v2/search`. */
export interface WpSearchResult {
  id: number | string;
  /** The title as plain text: wp-react removes the markup and decodes the entities WordPress sends. */
  title: string;
  url: string;
  /**
   * For posts `post` (and the post type in `subtype`). For terms, the taxonomy itself, e.g.
   * `category` or `genre`. For post formats `post-format`.
   */
  type: string;
  /** The post type, e.g. `post`, `page`, `product`. Only on post results. */
  subtype?: string;
  /** Present with `_embed`: the full post or term. */
  _embedded?: { self?: Array<Record<string, unknown>> };
  [key: string]: unknown;
}
