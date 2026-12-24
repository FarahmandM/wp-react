import { render, screen, waitFor } from '@testing-library/react';
import { mockHttp, requests } from '../../http';
import { WpPost } from '@components/WpPost';
import { WpMenu, describeMenuError } from '@components/WpMenu';
import { WpImage } from '@components/WpImage';
import { createWrapper, REST } from '../../testUtils';

test('WpPost renders sanitized title and content', () => {
  const post = {
    id: 1,
    title: { rendered: 'Test <em>Post</em>' },
    content: { rendered: '<p>Test content</p><img src=x onerror="window.hacked=1">' },
  } as any;
  const { container } = render(<WpPost post={post} />, { wrapper: createWrapper() });

  expect(screen.getByText('Test content')).toBeInTheDocument();
  expect(container.querySelector('h2 em')?.textContent).toBe('Post');
  expect(container.innerHTML).not.toContain('onerror');
});

test('WpMenu renders safe links and drops javascript: URLs', async () => {
  mockHttp(() => ({
    status: 200,
    data: {
      items: [
        { ID: 1, url: 'https://site.test/about', title: 'About' },
        { ID: 2, url: 'javascript:alert(document.cookie)', title: 'Evil' },
      ],
    },
  }));
  render(<WpMenu location="primary menu" />, { wrapper: createWrapper() });

  await waitFor(() => expect(screen.getByText('About')).toBeInTheDocument());
  expect(screen.getByText('About').closest('a')?.getAttribute('href')).toBe(
    'https://site.test/about'
  );
  expect(screen.getByText('Evil').closest('a')).toBeNull();
  expect(requests[0].url).toBe(`${REST}/menus/v1/locations/primary%20menu`);
});

test('WpMenu nested renders submenus as lists, with safe links', async () => {
  mockHttp(() => ({
    status: 200,
    data: {
      items: [
        { ID: 1, url: '/shop', title: 'Shop', menu_item_parent: '0' },
        { ID: 2, url: '/shoes', title: 'Shoes', menu_item_parent: '1' },
        { ID: 3, url: 'javascript:alert(1)', title: 'Evil', menu_item_parent: '2' },
        { ID: 4, url: '/about', title: 'About', menu_item_parent: '0' },
      ],
    },
  }));
  const { container } = render(<WpMenu location="primary" className="nav" nested />, {
    wrapper: createWrapper(),
  });
  await screen.findByText('Shoes');
  expect(container.innerHTML).toBe(
    '<nav class="nav"><ul class="menu">' +
      '<li class="menu-item menu-item-has-children"><a href="/shop">Shop</a><ul class="sub-menu">' +
      '<li class="menu-item menu-item-has-children"><a href="/shoes">Shoes</a><ul class="sub-menu">' +
      '<li class="menu-item"><span>Evil</span></li></ul></li></ul></li>' +
      '<li class="menu-item"><a href="/about">About</a></li></ul></nav>'
  );
});

test('WpImage sanitizes the caption and rejects unsafe sources', () => {
  const { container } = render(
    <WpImage
      image={{
        id: 1,
        source_url: 'javascript:alert(1)',
        caption: { rendered: '<p>Cap<script>x</script></p>' },
      }}
    />
  );
  expect(container.querySelector('img')).toBeNull();
  expect(container.querySelector('figcaption')?.innerHTML).toBe('<p>Cap</p>');
});

describe('WpMenu errors', () => {
  let errorSpy: jest.SpyInstance;
  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  test('explains a missing menu route without retrying', async () => {
    mockHttp(() => ({
      status: 404,
      data: { code: 'rest_no_route', message: 'No route was found.', data: { status: 404 } },
    }));
    const { container } = render(<WpMenu location="primary" />, { wrapper: createWrapper() });
    await waitFor(() =>
      expect(container.querySelector('[data-wp-menu-error="no-route"]')).not.toBeNull()
    );
    expect(screen.getByText('Menu loading error')).toBeInTheDocument();
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('WP-REST-API V2 Menus'))
    );
    expect(requests).toHaveLength(1);
  });

  test('reports a location without a menu and accepts a custom fallback', async () => {
    mockHttp(() => ({ status: 404, data: { code: 'rest_menu_not_found', message: 'Nope' } }));
    render(
      <WpMenu
        location="footer"
        errorFallback={(info) => <p>custom: {info.reason}</p>}
        loadingFallback={<p>wait</p>}
      />,
      { wrapper: createWrapper() }
    );
    expect(screen.getByText('wait')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('custom: not-found')).toBeInTheDocument());
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('"footer"')));
  });

  test('describeMenuError keeps other errors generic, and errorFallback can be a node', async () => {
    expect(describeMenuError(new Error('boom'), 'x')).toMatchObject({
      reason: 'error',
      message: expect.stringContaining('boom'),
    });
    mockHttp(() => ({ status: 403, data: { code: 'rest_forbidden', message: 'No' } }));
    render(<WpMenu location="x" errorFallback={null} />, { wrapper: createWrapper() });
    await waitFor(() => expect(requests).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText('Menu loading error')).toBeNull();
  });

  test('opens target=_blank items safely', async () => {
    mockHttp(() => ({
      status: 200,
      data: { items: [{ ID: 1, url: 'https://ext.test/', title: 'Ext', target: '_blank' }] },
    }));
    render(<WpMenu location="primary" />, { wrapper: createWrapper() });
    const link = await screen.findByText('Ext');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
