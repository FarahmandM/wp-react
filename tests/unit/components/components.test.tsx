import { render, screen, waitFor } from '@testing-library/react';
import { mockHttp, requests } from '../../http';
import { WpPost } from '@components/WpPost';
import { WpMenu } from '@components/WpMenu';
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
