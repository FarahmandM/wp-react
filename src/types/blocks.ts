/**
 * A Gutenberg block, in the shape of WordPress's `parse_blocks()` (PHP) and wp-react's
 * `parseBlocks()`.
 */
export interface WpBlock {
  /** `core/paragraph`, `core/image`, `acme/hero`… `null` for HTML outside any block (classic content). */
  blockName: string | null;
  /** The block's attributes from its comment delimiter, e.g. `{ "level": 2 }`. */
  attrs: Record<string, unknown>;
  innerBlocks: WpBlock[];
  /** The block's own saved HTML, without its inner blocks. */
  innerHTML: string;
  /** The saved HTML split around inner blocks: `null` marks where each inner block goes. */
  innerContent: Array<string | null>;
  /**
   * The HTML WordPress renders for this block (`render_block()`), when the source provides it.
   * Needed for dynamic blocks (latest posts, navigation, shortcodes…), whose saved HTML is empty.
   */
  rendered?: string;
}
