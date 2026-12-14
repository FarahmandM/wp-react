import React from 'react';
import { render } from '@testing-library/react';
import { WpBlocks, type WpBlockComponentProps } from '@components/WpBlocks';
import { blockToHtml, getPostBlocks, normalizeBlocks, parseBlocks } from '@utils/blocks';

const CONTENT = [
  '<!-- wp:heading {"level":2} --><h2 class="wp-block-heading">Title</h2><!-- /wp:heading -->',
  '<!-- wp:paragraph --><p>Hello <strong>world</strong><img src=x onerror="alert(1)"></p><!-- /wp:paragraph -->',
  '<!-- wp:image {"id":7,"sizeSlug":"large"} --><figure class="wp-block-image"><img src="https://site.test/a.jpg" alt="A"/></figure><!-- /wp:image -->',
  '<!-- wp:group {"layout":{"type":"constrained"}} --><div class="wp-block-group is-layout-constrained" style="padding:1rem;background-image:url(https://evil.test/x.png)" data-x="1" onclick="alert(1)">',
  '<!-- wp:image {"id":8} --><figure class="wp-block-image"><img src="https://site.test/b.jpg" alt="B"/></figure><!-- /wp:image -->',
  '</div><!-- /wp:group -->',
  '<!-- wp:acme/counter {"start":3} /-->',
].join('\n\n');

describe('parseBlocks', () => {
  test('parses blocks, attributes, nesting and void blocks', () => {
    const all = parseBlocks(CONTENT);
    // Like parse_blocks(), the whitespace between blocks is kept as freeform blocks.
    expect(all.filter((b) => b.blockName === null).map((b) => b.innerHTML)).toEqual([
      '\n\n',
      '\n\n',
      '\n\n',
      '\n\n',
    ]);
    const blocks = all.filter((b) => b.blockName);
    expect(blocks.map((b) => b.blockName)).toEqual([
      'core/heading',
      'core/paragraph',
      'core/image',
      'core/group',
      'acme/counter',
    ]);
    expect(blocks[0].attrs).toEqual({ level: 2 });
    const group = blocks[3];
    expect(group.innerBlocks[0]).toMatchObject({ blockName: 'core/image', attrs: { id: 8 } });
    expect(group.innerContent[1]).toBeNull();
    expect(blocks[4]).toMatchObject({ attrs: { start: 3 }, innerHTML: '', innerContent: [] });
  });

  test('keeps classic HTML as freeform blocks and ordinary comments as HTML', () => {
    const blocks = parseBlocks('<p>Classic</p><!-- more --><!-- wp:separator /--> \n ');
    expect(blocks.map((b) => b.blockName)).toEqual([null, 'core/separator', null]);
    expect(blocks[2].innerHTML).toBe(' \n ');
    expect(blocks[0]).toMatchObject({ blockName: null, innerHTML: '<p>Classic</p><!-- more -->' });
    expect(parseBlocks('')).toEqual([]);
    expect(parseBlocks(null)).toEqual([]);
  });

  test('recovers from malformed input', () => {
    // Bad JSON: the block keeps empty attributes.
    expect(
      parseBlocks('<!-- wp:paragraph {nope} --><p>x</p><!-- /wp:paragraph -->')[0]
    ).toMatchObject({
      blockName: 'core/paragraph',
      attrs: {},
    });
    // Unclosed blocks are closed at the end; inner unclosed blocks when the parent closes.
    const unclosed = parseBlocks(
      '<!-- wp:group --><div><!-- wp:paragraph --><p>a</p></div><!-- /wp:group --><!-- wp:quote --><q>b</q>'
    );
    expect(unclosed.map((b) => b.blockName)).toEqual(['core/group', 'core/quote']);
    expect(unclosed[0].innerBlocks[0].blockName).toBe('core/paragraph');
    // A stray closer and invalid names stay as text.
    const stray = parseBlocks('<!-- /wp:nothing --><!-- wp:Bad! --><!-- /wp:x {"a":1} -->');
    expect(stray).toHaveLength(1);
    expect(stray[0].blockName).toBeNull();
    // Unterminated comments.
    expect(parseBlocks('<p>a</p><!-- wp:paragraph')[0].innerHTML).toBe('<p>a</p><!-- wp:paragraph');
    // Arrays and primitives as attributes are ignored.
    expect(parseBlocks('<!-- wp:a [1] /-->')[0].attrs).toEqual({});
    expect(parseBlocks('<!-- wp:a/b/-->')[0].blockName).toBe('a/b');
    expect(parseBlocks('<!-- wp:spacer/-->')[0].blockName).toBe('core/spacer');
  });

  test('is linear on hostile input', () => {
    const start = Date.now();
    parseBlocks('<!-- wp:a '.repeat(20000) + '-->');
    parseBlocks('<!-- /wp:a x '.repeat(20000) + '-->');
    parseBlocks('<!--'.repeat(50000));
    parseBlocks('<!-- wp:group -->'.repeat(5000));
    expect(Date.now() - start).toBeLessThan(1500);
  });
});

test('normalizeBlocks accepts PHP parse_blocks() output', () => {
  const blocks = normalizeBlocks([
    {
      blockName: 'core/latest-posts',
      attrs: [],
      innerBlocks: [],
      innerHTML: '',
      innerContent: [],
      rendered: '<ul><li>Post</li></ul>',
    },
    { blockName: null, attrs: {}, innerHTML: '<p>x</p>' },
    null,
    'junk',
  ]);
  expect(blocks).toHaveLength(2);
  expect(blocks[0].attrs).toEqual({});
  expect(blockToHtml(blocks[0])).toBe('<ul><li>Post</li></ul>');
  expect(blocks[1].innerContent).toEqual(['<p>x</p>']);
  expect(normalizeBlocks('nope')).toEqual([]);
});

test('getPostBlocks prefers a blocks field, then content.raw', () => {
  expect(getPostBlocks({ blocks: [{ blockName: 'core/a', innerHTML: '' }] })![0].blockName).toBe(
    'core/a'
  );
  expect(getPostBlocks({ content: { raw: '<!-- wp:b /-->' } })![0].blockName).toBe('core/b');
  expect(getPostBlocks({ content: { rendered: '<p>x</p>' } })).toBeNull();
  expect(getPostBlocks(null)).toBeNull();
});

describe('<WpBlocks>', () => {
  const Image = ({ attrs }: WpBlockComponentProps) => (
    <img data-testid="img" data-id={String(attrs.id)} />
  );
  const Counter = ({ attrs }: WpBlockComponentProps) => <output>{String(attrs.start)}</output>;

  test('renders default blocks as sanitized HTML', () => {
    const { container } = render(<WpBlocks content={CONTENT} className="entry" />);
    expect(container.querySelector('.entry h2')!.textContent).toBe('Title');
    expect(container.querySelector('strong')!.textContent).toBe('world');
    expect(container.innerHTML).not.toContain('onerror');
    expect(container.innerHTML).not.toContain('onclick');
    expect(container.querySelectorAll('[data-wp-block="core/image"]')).toHaveLength(1);
  });

  test('uses custom components, also inside container blocks', () => {
    const { container } = render(
      <WpBlocks content={CONTENT} components={{ 'core/image': Image, 'acme/counter': Counter }} />
    );
    const images = container.querySelectorAll('[data-testid="img"]');
    expect([...images].map((i) => i.getAttribute('data-id'))).toEqual(['7', '8']);
    const group = container.querySelector('.wp-block-group') as HTMLElement;
    expect(group.tagName).toBe('DIV');
    expect(group.className).toBe('wp-block-group is-layout-constrained');
    expect(group.style.padding).toBe('1rem');
    expect(group.style.backgroundImage).toBe('');
    expect(group.getAttribute('data-x')).toBe('1');
    expect(group.getAttribute('onclick')).toBeNull();
    expect(group.querySelector('[data-testid="img"]')!.getAttribute('data-id')).toBe('8');
    expect(container.querySelector('output')!.textContent).toBe('3');
  });

  test('passes rendered inner blocks and sanitized HTML to custom components', () => {
    const Group = ({ children, html }: WpBlockComponentProps) => (
      <section data-html={html.length > 0 ? 'yes' : 'no'}>{children}</section>
    );
    const { container } = render(
      <WpBlocks content={CONTENT} components={{ 'core/group': Group, 'core/image': Image }} />
    );
    const section = container.querySelector('section')!;
    expect(section.getAttribute('data-html')).toBe('yes');
    expect(section.querySelector('[data-testid="img"]')).not.toBeNull();
  });

  test('falls back to HTML when a container cannot be split, and warns once', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const content =
      '<!-- wp:columns --><div class="cols"><p>intro</p><!-- wp:image {"id":1} --><figure><img src="https://site.test/c.jpg"/></figure><!-- /wp:image --><p>between</p></div><!-- /wp:columns -->';
    const { container } = render(
      <WpBlocks content={content} components={{ 'core/image': Image }} />
    );
    expect(container.querySelector('[data-testid="img"]')).toBeNull();
    expect(container.querySelector('.cols img')).not.toBeNull();
    render(<WpBlocks content={content} components={{ 'core/image': Image }} />);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  test('maps unknown wrapper tags to div and keeps nested wrappers', () => {
    const content =
      '<!-- wp:group --><marquee class="m"><section id="s" aria-label="x"><!-- wp:image {"id":2} --><figure></figure><!-- /wp:image --></section></marquee><!-- /wp:group -->';
    const { container } = render(
      <WpBlocks content={content} components={{ 'core/image': Image }} />
    );
    const outer = container.querySelector('.m')!;
    expect(outer.tagName).toBe('DIV');
    expect(outer.querySelector('section#s')!.getAttribute('aria-label')).toBe('x');
  });

  test('reads a post: blocks field, content.raw, or rendered HTML', () => {
    const fromField = render(
      <WpBlocks
        post={{
          blocks: [
            {
              blockName: 'acme/counter',
              attrs: { start: 9 },
              innerBlocks: [],
              innerHTML: '',
              innerContent: [],
            },
          ],
        }}
        components={{ 'acme/counter': Counter }}
      />
    );
    expect(fromField.container.textContent).toBe('9');
    const fromRendered = render(
      <WpBlocks post={{ content: { rendered: '<p>Rendered</p><script>x</script>' } }} />
    );
    expect(fromRendered.container.innerHTML).toContain('<p>Rendered</p>');
    expect(fromRendered.container.innerHTML).not.toContain('script');
    expect(render(<WpBlocks />).container.innerHTML).toBe('');
    const blocks = parseBlocks('<!-- wp:acme/counter {"start":1} /-->');
    expect(
      render(<WpBlocks blocks={blocks} components={{ 'acme/counter': Counter }} />).container
        .textContent
    ).toBe('1');
  });
});

test('parseBlocks returns exactly what WordPress parse_blocks() returns', () => {
  // Captured from WordPress 7.2: post_content, and parse_blocks() of it via the `blocks` REST field.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fixture = require('../../fixtures/parse-blocks-wp-7.2.json');
  // PHP encodes empty attributes as `[]`; normalizeBlocks (used for the REST field) makes them `{}`.
  expect(fixture.parsed[0].attrs).toEqual([]);
  expect(parseBlocks(fixture.content)).toEqual(normalizeBlocks(fixture.parsed));
});
