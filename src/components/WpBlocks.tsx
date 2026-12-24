import React, { useMemo } from 'react';
import type { WpBlock } from '@models/blocks';
import { sanitizeHtml } from '@utils/sanitize';
import { blockToHtml, getPostBlocks, parseBlocks } from '@utils/blocks';
import { readAttributes, readTagName, isSpace } from '@utils/htmlTags';

export interface WpBlockComponentProps {
  block: WpBlock;
  /** The block's attributes (same as `block.attrs`). */
  attrs: Record<string, unknown>;
  /** The inner blocks, already rendered (with your components where you gave them). */
  children?: React.ReactNode;
  /** The block's default HTML, sanitized, e.g. to render it as it is or to read from it. */
  html: string;
}

export type WpBlockComponent = React.ComponentType<WpBlockComponentProps>;

export interface WpBlocksProps {
  /** Parsed blocks, e.g. from `parseBlocks()` or a `blocks` REST field. */
  blocks?: WpBlock[];
  /** Serialized block content (a post's `content.raw`). */
  content?: string;
  /**
   * A post. Its `blocks` field or `content.raw` is used when available, else its
   * `content.rendered` is shown as one HTML block.
   */
  post?: {
    blocks?: unknown;
    content?: { raw?: string; rendered?: string };
  } | null;
  /** Your components by block name, e.g. `{ 'core/image': MyImage, 'acme/hero': Hero }`. */
  components?: Record<string, WpBlockComponent>;
  /** Wrap the blocks in a `<div>` with this class. */
  className?: string;
}

const CONTENTS: React.CSSProperties = { display: 'contents' };

/** Renders sanitized HTML without adding layout (`display: contents`). */
const Html = ({ html, name }: { html: string; name: string | null }) =>
  html.trim() ? (
    <div
      data-wp-block={name ?? 'html'}
      style={CONTENTS}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  ) : null;

const WRAPPER_TAGS = new Set([
  'div',
  'section',
  'article',
  'aside',
  'header',
  'footer',
  'main',
  'nav',
  'figure',
  'figcaption',
  'blockquote',
  'ul',
  'ol',
  'li',
  'p',
  'span',
  'details',
  'summary',
  'table',
  'thead',
  'tbody',
  'tr',
  'td',
  'th',
  'dl',
  'dt',
  'dd',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'pre',
  'address',
]);
const SIMPLE_ATTRS = new Set(['id', 'role', 'lang', 'dir', 'title']);

const camelCase = (prop: string) =>
  prop.startsWith('--') ? prop : prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** CSS functions that load something. A backslash could spell them with escapes. */
const UNSAFE_CSS = ['url(', 'image(', 'image-set(', 'cross-fade(', 'src(', 'expression(', '\\'];

/** Inline styles from block markup, without anything that can load or run code. */
const parseStyle = (style: string): React.CSSProperties => {
  const out: Record<string, string> = {};
  for (const rule of style.split(';')) {
    const colon = rule.indexOf(':');
    if (colon <= 0) continue;
    const prop = rule.slice(0, colon).trim().toLowerCase();
    const value = rule.slice(colon + 1).trim();
    const lower = value.toLowerCase();
    if (!/^-{0,2}[a-z][a-z0-9-]*$/.test(prop) || !value) continue;
    if (UNSAFE_CSS.some((part) => lower.includes(part)) || lower.includes('javascript:')) continue;
    out[camelCase(prop)] = value;
  }
  return out as React.CSSProperties;
};

/** Safe React props for a wrapper element taken from block markup. */
const toProps = (attrs: Record<string, string>): Record<string, unknown> => {
  const props: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (name === 'class') props.className = value;
    else if (name === 'style') props.style = parseStyle(value);
    else if (SIMPLE_ATTRS.has(name) || name.startsWith('data-') || name.startsWith('aria-'))
      props[name] = value;
  }
  return props;
};

/** `<div class="a"><div class="b">` → the opening tags, or null if the text is anything else. */
const readOpeningTags = (html: string) => {
  const tags: Array<{ tag: string; props: Record<string, unknown> }> = [];
  let i = 0;
  while (i < html.length) {
    while (isSpace(html[i])) i++;
    if (i >= html.length) break;
    if (html[i] !== '<') return null;
    const { name, end: nameEnd } = readTagName(html, i + 1);
    if (!name) return null;
    const { attrs, end } = readAttributes(html, nameEnd);
    tags.push({ tag: WRAPPER_TAGS.has(name) ? name : 'div', props: toProps(attrs) });
    i = end;
  }
  return tags;
};

/** Counts `</tag>` closers; null if the text holds anything else. */
const countClosingTags = (html: string): number | null => {
  let count = 0;
  let i = 0;
  while (i < html.length) {
    while (isSpace(html[i])) i++;
    if (i >= html.length) break;
    if (html[i] !== '<' || html[i + 1] !== '/') return null;
    const close = html.indexOf('>', i);
    if (close === -1) return null;
    count++;
    i = close + 1;
  }
  return count;
};

/** Splits a container block into wrapper elements around its inner blocks, when the markup allows. */
const containerWrappers = (block: WpBlock) => {
  const parts = block.innerContent;
  if (parts.length < 2) return null;
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (typeof first !== 'string' || typeof last !== 'string') return null;
  if (parts.slice(1, -1).some((p) => typeof p === 'string' && p.trim())) return null;
  const tags = readOpeningTags(first);
  if (!tags || !tags.length || countClosingTags(last) !== tags.length) return null;
  return tags;
};

/** Own keys only: a block named `constructor` must not find `Object.prototype.constructor`. */
const customComponent = (block: WpBlock, components: Record<string, WpBlockComponent>) =>
  block.blockName && Object.prototype.hasOwnProperty.call(components, block.blockName)
    ? components[block.blockName]
    : undefined;

const hasCustom = (block: WpBlock, components: Record<string, WpBlockComponent>): boolean =>
  block.innerBlocks.some(
    (inner) => !!customComponent(inner, components) || hasCustom(inner, components)
  );

let warned = false;

function renderBlock(
  block: WpBlock,
  components: Record<string, WpBlockComponent>,
  key: React.Key
): React.ReactNode {
  const Custom = customComponent(block, components);
  if (Custom) {
    return (
      <Custom key={key} block={block} attrs={block.attrs} html={sanitizeHtml(blockToHtml(block))}>
        {block.innerBlocks.length
          ? block.innerBlocks.map((inner, i) => renderBlock(inner, components, i))
          : undefined}
      </Custom>
    );
  }
  if (block.innerBlocks.length && hasCustom(block, components)) {
    const wrappers = containerWrappers(block);
    if (wrappers) {
      const children = block.innerBlocks.map((inner, i) => renderBlock(inner, components, i));
      return wrappers.reduceRight<React.ReactNode>(
        (inner, { tag, props }, depth) =>
          React.createElement(tag, { ...props, key: depth === 0 ? key : undefined }, inner),
        children
      );
    }
    if (!warned) {
      warned = true;
      console.warn(
        `wp-react: <WpBlocks> could not split the markup of "${block.blockName}" around its inner ` +
          'blocks, so it is rendered as HTML and custom components inside it are not used. ' +
          'Give it a component too.'
      );
    }
  }
  return <Html key={key} name={block.blockName} html={sanitizeHtml(blockToHtml(block))} />;
}

/**
 * Renders Gutenberg content block by block. Blocks with a component in `components` render
 * through it; every other block renders as its sanitized HTML.
 *
 * ```tsx
 * <WpBlocks post={post} components={{ 'core/image': Image, 'core/gallery': Gallery }} />
 * ```
 */
export const WpBlocks: React.FC<WpBlocksProps> = ({
  blocks,
  content,
  post,
  components = {},
  className,
}) => {
  const parsed = useMemo<WpBlock[] | null>(() => {
    if (blocks) return blocks;
    if (typeof content === 'string') return parseBlocks(content);
    return getPostBlocks(post);
  }, [blocks, content, post]);

  const rendered = parsed ? (
    parsed.map((block, i) => renderBlock(block, components, i))
  ) : post?.content?.rendered ? (
    <Html name={null} html={sanitizeHtml(post.content.rendered)} />
  ) : null;

  return className ? <div className={className}>{rendered}</div> : <>{rendered}</>;
};
