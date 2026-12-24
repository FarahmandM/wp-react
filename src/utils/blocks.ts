import type { WpBlock } from '@models/blocks';

/*
 * A parser for the block serialization format WordPress stores in `post_content`:
 *
 *   <!-- wp:namespace/name {"json":"attributes"} --> inner HTML <!-- /wp:namespace/name -->
 *   <!-- wp:name /-->                       (a block without content)
 *
 * A name without a namespace belongs to `core/`. HTML outside any block becomes a "freeform"
 * block (`blockName: null`). The parser works in a single pass over the text.
 */

const NAME = /^[a-z][a-z0-9_-]*(?:\/[a-z][a-z0-9_-]*)?$/;

interface Delimiter {
  kind: 'open' | 'close' | 'void';
  name: string;
  attrs: Record<string, unknown>;
  start: number;
  end: number;
}

const isSpace = (ch: string | undefined) =>
  ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === '\f';

const parseAttrs = (json: string): Record<string, unknown> => {
  if (!json) return {};
  try {
    const value = JSON.parse(json);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};

/** Reads a delimiter at `start` (which points at `<!--`), or returns null if it is not one. */
const readDelimiter = (html: string, start: number, closeAt: number): Delimiter | null => {
  let i = start + 4;
  if (!isSpace(html[i])) return null;
  while (isSpace(html[i])) i++;
  const closer = html[i] === '/';
  if (closer) i++;
  if (html.slice(i, i + 3) !== 'wp:') return null;
  i += 3;
  const nameStart = i;
  while (i < closeAt && !isSpace(html[i]) && html[i] !== '/') i++;
  // A namespace separator is part of the name; a "/" right before "-->" marks a void block.
  if (html[i] === '/' && !html.startsWith('-->', i + 1) && !isSpace(html[i + 1])) {
    i++;
    while (i < closeAt && !isSpace(html[i]) && html[i] !== '/') i++;
  }
  const rawName = html.slice(nameStart, i);
  if (!NAME.test(rawName)) return null;
  let body = html.slice(i, closeAt).trim();
  const isVoid = body.endsWith('/');
  if (isVoid) body = body.slice(0, -1).trim();
  if (closer && (body || isVoid)) return null;
  return {
    kind: closer ? 'close' : isVoid ? 'void' : 'open',
    name: rawName.includes('/') ? rawName : `core/${rawName}`,
    attrs: closer ? {} : parseAttrs(body),
    start,
    end: closeAt + 3,
  };
};

const newBlock = (name: string | null, attrs: Record<string, unknown>): WpBlock => ({
  blockName: name,
  attrs,
  innerBlocks: [],
  innerHTML: '',
  innerContent: [],
});

const addHtml = (block: WpBlock, html: string) => {
  if (!html) return;
  block.innerHTML += html;
  const last = block.innerContent.length - 1;
  if (last >= 0 && typeof block.innerContent[last] === 'string') {
    block.innerContent[last] += html;
  } else {
    block.innerContent.push(html);
  }
};

/**
 * Parses serialized block content (a post's `content.raw`) into blocks. Never throws:
 * malformed or unbalanced delimiters are closed or kept as HTML.
 */
export const parseBlocks = (content: string | null | undefined): WpBlock[] => {
  const html = content ?? '';
  const output: WpBlock[] = [];
  const stack: WpBlock[] = [];
  // How many blocks of each name are open, so stray closers do not search the whole stack.
  const open = new Map<string | null, number>();
  const count = (name: string | null, change: number) =>
    open.set(name, (open.get(name) ?? 0) + change);
  let pos = 0;
  let closeAt = -1;

  const emit = (block: WpBlock) => {
    const parent = stack[stack.length - 1];
    if (parent) {
      parent.innerBlocks.push(block);
      parent.innerContent.push(null);
    } else {
      output.push(block);
    }
  };
  const text = (value: string) => {
    if (!value) return;
    const parent = stack[stack.length - 1];
    if (parent) addHtml(parent, value);
    else {
      // Like parse_blocks(): HTML between top-level blocks, whitespace included, is a freeform block.
      const last = output[output.length - 1];
      if (last && last.blockName === null) addHtml(last, value);
      else {
        const freeform = newBlock(null, {});
        addHtml(freeform, value);
        output.push(freeform);
      }
    }
  };

  let search = 0;
  while (search < html.length) {
    const start = html.indexOf('<!--', search);
    if (start === -1) break;
    if (closeAt < start + 4) closeAt = html.indexOf('-->', start + 4);
    if (closeAt === -1) break;
    const delimiter = readDelimiter(html, start, closeAt);
    if (!delimiter) {
      // Not a block delimiter: an ordinary HTML comment, which ends at the first "-->".
      search = closeAt + 3;
      continue;
    }
    text(html.slice(pos, delimiter.start));
    pos = search = delimiter.end;

    if (delimiter.kind === 'open') {
      stack.push(newBlock(delimiter.name, delimiter.attrs));
      count(delimiter.name, 1);
    } else if (delimiter.kind === 'void') {
      emit(newBlock(delimiter.name, delimiter.attrs));
    } else {
      // Close the matching block, closing any unclosed blocks inside it first.
      if (!open.get(delimiter.name)) {
        text(html.slice(delimiter.start, delimiter.end)); // a stray closer stays as HTML
        continue;
      }
      let closed: WpBlock;
      do {
        closed = stack.pop()!;
        count(closed.blockName, -1);
        emit(closed);
      } while (closed.blockName !== delimiter.name);
    }
  }
  text(html.slice(pos));
  while (stack.length) emit(stack.pop()!);
  return output;
};

/** Normalizes blocks from PHP's `parse_blocks()` (where empty `attrs` arrive as `[]`). */
export const normalizeBlocks = (blocks: unknown): WpBlock[] => {
  if (!Array.isArray(blocks)) return [];
  return blocks
    .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
    .map((b) => {
      const innerBlocks = normalizeBlocks(b.innerBlocks);
      const innerHTML = typeof b.innerHTML === 'string' ? b.innerHTML : '';
      const innerContent = Array.isArray(b.innerContent)
        ? (b.innerContent as unknown[]).map((c) => (typeof c === 'string' ? c : null))
        : [innerHTML];
      return {
        blockName: typeof b.blockName === 'string' ? b.blockName : null,
        attrs:
          b.attrs && typeof b.attrs === 'object' && !Array.isArray(b.attrs)
            ? (b.attrs as Record<string, unknown>)
            : {},
        innerBlocks,
        innerHTML,
        innerContent,
        ...(typeof b.rendered === 'string' ? { rendered: b.rendered } : {}),
      };
    });
};

/**
 * The HTML of a block with its inner blocks: what WordPress rendered when the source provides
 * it (`rendered`), else the saved HTML. Not sanitized: pass it through `sanitizeHtml`.
 */
export const blockToHtml = (block: WpBlock): string => {
  if (typeof block.rendered === 'string') return block.rendered;
  let inner = 0;
  return block.innerContent
    .map((part) => (part === null ? blockToHtml(block.innerBlocks[inner++] ?? EMPTY) : part))
    .join('');
};

const EMPTY: WpBlock = newBlock(null, {});

/**
 * The blocks of a post, from the best source it has: a `blocks` field (see the docs for the
 * snippet that adds it), or `content.raw` (edit context). `null` if the post has neither.
 */
export const getPostBlocks = (
  post: { blocks?: unknown; content?: { raw?: string; rendered?: string } } | null | undefined
): WpBlock[] | null => {
  if (!post) return null;
  if (Array.isArray(post.blocks)) return normalizeBlocks(post.blocks);
  const raw = post.content?.raw;
  if (typeof raw === 'string' && raw.includes('<!-- wp:')) return parseBlocks(raw);
  return null;
};
