---
title: Gutenberg blocks
description: 'Render WordPress block editor content block by block with WpBlocks, and replace any block with your own React component.'
---

# Gutenberg blocks

`<WpBlocks>` renders post content block by block. Blocks you give a component render through it; every other block
renders as its own sanitized HTML. So you can replace the blocks you care about (images, embeds, buttons, your custom
blocks) with React components, and keep the rest as WordPress made it.

```tsx
import { WpBlocks, type WpBlockComponentProps } from 'wp-react';
import Image from 'next/image';

function ImageBlock({ attrs, html }: WpBlockComponentProps) {
  const { url, alt, width, height } = attrs as {
    url?: string;
    alt?: string;
    width?: number;
    height?: number;
  };
  if (!url || !width || !height) return <div dangerouslySetInnerHTML={{ __html: html }} />;
  return <Image src={url} alt={alt ?? ''} width={width} height={height} />;
}

function Callout({ attrs, children }: WpBlockComponentProps) {
  return <aside className={`callout callout--${attrs.tone ?? 'info'}`}>{children}</aside>;
}

export function Article({ post }) {
  return (
    <WpBlocks
      post={post}
      className="entry-content"
      components={{ 'core/image': ImageBlock, 'acme/callout': Callout }}
    />
  );
}
```

A component receives:

| Prop       | Description                                                                      |
| ---------- | -------------------------------------------------------------------------------- |
| `block`    | The `WpBlock`: `blockName`, `attrs`, `innerBlocks`, `innerHTML`, `innerContent`. |
| `attrs`    | The block's attributes, as saved by the editor.                                  |
| `children` | The inner blocks, already rendered (with your components where you gave them).   |
| `html`     | The block's own HTML, sanitized: render it as a fallback, or read from it.       |

`attrs` come from the post content, which editors write: treat them as untrusted, like any user input.

Components work at any depth. When a block with a component is inside a container (`core/group`, `core/columns`, …)
that has none, the container's wrapper elements are rebuilt as React elements around its inner blocks, with their
classes, ids, `data-*`, `aria-*` and inline styles (without `url(...)`). If a container's markup cannot be split that
way, it renders as HTML and a warning is logged once; give that container a component too.

Default blocks render inside `<div data-wp-block="core/paragraph" style="display: contents">`, which adds no layout,
so your theme's block CSS still applies. Load the block styles you need, e.g. `@wordpress/block-library`'s
`build-style/style.css`, or your own.

## Where the blocks come from

`<WpBlocks>` takes one of:

- `blocks`: parsed blocks, e.g. from a REST field (below) or from `parseBlocks()`.
- `content`: serialized block content, the `<!-- wp:paragraph -->` markup saved in the database.
- `post`: it uses the post's `blocks` field if present, else `content.raw` if it holds blocks, else it renders
  `content.rendered` as one HTML block, so the page still shows something.

The public REST API sends only `content.rendered`, in which the block comments are gone. `content.raw` is sent only
with `context=edit`, which needs a user who can edit the post. So for public pages, add a `blocks` field to the REST
API. Add this to your theme's `functions.php` or with the Code Snippets plugin:

```php
add_action('rest_api_init', function () {
    // What a visitor can see of some HTML: its text, without spaces and punctuation.
    $text = fn ($html) => preg_replace('/[^\p{L}\p{N}]+/u', '', html_entity_decode(wp_strip_all_tags($html), ENT_QUOTES, 'UTF-8'));
    // What WordPress does with the content of a post besides rendering its blocks.
    $format = fn ($html) => capital_P_dangit(wptexturize($html));
    $finish = fn ($html) => convert_smilies(do_shortcode($format($GLOBALS['wp_embed']->autoembed($html))));

    register_rest_field(['post', 'page'], 'blocks', [
        'get_callback' => function ($data) use ($text, $format, $finish) {
            $post = get_post($data['id']);
            if (!$post || post_password_required($post) || !has_blocks($post->post_content)) {
                return null; // wp-react falls back to content.rendered
            }

            // Never send more than WordPress shows: a membership plugin, a shortcode or the
            // editor's "Hide" may keep a part of the post from visitors.
            $page      = $data['content']['rendered'] ?? apply_filters('the_content', $post->post_content);
            $page_text = $text($page);
            $is_shown  = function ($html) use ($text, $page, $page_text) {
                preg_match_all('/\ssrc=["\']([^"\']+)/i', $html, $files);
                foreach ($files[1] as $file) {
                    if (strpos($page, $file) === false) {
                        return false;
                    }
                }
                $part = $text($html);
                return $part === '' || strpos($page_text, $part) !== false;
            };

            $all_shown = true;
            $convert   = function (array $blocks) use (&$convert, &$all_shown, $is_shown, $format, $finish) {
                return array_map(function ($block) use ($convert, &$all_shown, $is_shown, $format, $finish) {
                    $html      = $finish(render_block($block));
                    $all_shown = $all_shown && $is_shown($html);
                    $is_hidden = ($block['attrs']['metadata']['blockVisibility'] ?? true) === false;
                    if ($is_hidden || (trim($html) === '' && trim($block['innerHTML']) . implode('', array_column($block['innerBlocks'], 'blockName')) !== '')) {
                        return ['blockName' => null, 'attrs' => [], 'innerBlocks' => [], 'innerHTML' => '', 'innerContent' => [], 'rendered' => ''];
                    }
                    $block['rendered'] = $html;
                    foreach ($block['innerContent'] as $saved) {
                        if (is_string($saved) && !$is_shown($format($saved))) { // e.g. a shortcode
                            return ['innerBlocks' => [], 'innerHTML' => $html, 'innerContent' => [$html]] + $block;
                        }
                    }
                    $block['innerBlocks'] = $convert($block['innerBlocks']);
                    return $block;
                }, $blocks);
            };
            $blocks = $convert(parse_blocks($post->post_content));
            return $all_shown ? $blocks : null;
        },
        'schema' => ['type' => ['array', 'null'], 'context' => ['view', 'edit']],
    ]);
});
```

::: danger Update older copies of this snippet
Versions from before January 2027 also sent parts of a post that WordPress hides from visitors: text behind a membership
plugin or shortcode, and blocks hidden in the editor. If you use the snippet, replace it with this one.
:::

If a plugin changes the content in a way the snippet cannot follow, the field is `null` and wp-react shows
`content.rendered`. The settings of a block (`attrs`) are public, so do not keep anything secret in them.

::: warning Use at your own risk
This code is an example, provided as-is under the [MIT License](https://github.com/FarahmandM/wp-react/blob/master/LICENSE), without warranty.
Review it and test it on a staging site before using it in production; you are responsible for the code you run on
your site.
:::

`rendered` is the HTML WordPress outputs for the block. wp-react uses it instead of the saved markup when present,
which matters for dynamic blocks such as Latest Posts, Navigation or blocks from plugins, whose saved markup is empty.
Add your custom post types to the first argument.

With `_fields`, request it: `usePostBySlug(slug, { params: { _fields: 'id,title,content,blocks' } })`.

## Parsing yourself

`parseBlocks`, `normalizeBlocks`, `blockToHtml` and `getPostBlocks` are exported from `wp-react` and
`wp-react/server`:

```ts
import { parseBlocks } from 'wp-react/server';

const blocks = parseBlocks(post.content.raw);
const headings = blocks.filter((b) => b.blockName === 'core/heading'); // e.g. for a table of contents
```

`parseBlocks` follows WordPress's own parser (`parse_blocks()`): the same block names, attributes, `innerHTML` and
`innerContent`, with HTML between blocks as freeform blocks (`blockName: null`). It never throws: malformed or unclosed
comments are kept as HTML.

## Limitations

- HTML is sanitized with DOMPurify, like `<WpPost>`. Scripts and event handlers are removed, so blocks that need
  JavaScript (some sliders, forms, embeds) need a component.
- Saved markup is what was saved: without the `rendered` field, dynamic blocks show what the editor stored (often
  nothing), and shortcodes are not expanded.
- `core/embed` blocks hold only the URL (`attrs.url`, `attrs.providerNameSlug`); render them with a component.
