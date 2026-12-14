import React from 'react';
import { render } from '@testing-library/react';
import { WpImage } from '@components/WpImage';
import { getImageCandidates, getImageSize, getImageSrcSet } from '@utils/images';

const U = 'https://site.test/wp-content/uploads/2026/12';
const media = {
  id: 7,
  source_url: `${U}/photo.jpg`,
  alt_text: 'A photo',
  caption: { rendered: '<p>Nice <script>x</script></p>' },
  media_details: {
    width: 2000,
    height: 1000,
    sizes: {
      thumbnail: { width: 150, height: 150, source_url: `${U}/photo-150x150.jpg` },
      medium: { width: 300, height: 150, source_url: `${U}/photo-300x150.jpg` },
      large: { width: 1024, height: 512, source_url: `${U}/photo-1024x512.jpg` },
      evil: { width: 500, height: 250, source_url: 'javascript:alert(1)' },
      full: { width: 2000, height: 1000, source_url: `${U}/photo.jpg` },
    },
  },
};

test('getImageCandidates skips cropped, unsafe and duplicate sizes', () => {
  expect(getImageCandidates(media).map((c) => [c.name, c.width])).toEqual([
    ['medium', 300],
    ['large', 1024],
    ['full', 2000],
  ]);
  expect(getImageCandidates(null)).toEqual([]);
});

test('getImageSrcSet builds a width descriptor list and honours maxWidth', () => {
  expect(getImageSrcSet(media)).toBe(
    `${U}/photo-300x150.jpg 300w, ${U}/photo-1024x512.jpg 1024w, ${U}/photo.jpg 2000w`
  );
  expect(getImageSrcSet(media, { maxWidth: 1100 })).toBe(
    `${U}/photo-300x150.jpg 300w, ${U}/photo-1024x512.jpg 1024w`
  );
  expect(getImageSrcSet(media, { maxWidth: 400 })).toBeUndefined();
  expect(getImageSrcSet({ id: 1, source_url: `${U}/a.jpg` })).toBeUndefined();
});

test('getImageSize returns a named size or the original', () => {
  expect(getImageSize(media, 'medium')).toEqual({
    url: `${U}/photo-300x150.jpg`,
    width: 300,
    height: 150,
  });
  expect(getImageSize(media, 'missing')).toEqual({
    url: `${U}/photo.jpg`,
    width: 2000,
    height: 1000,
  });
  expect(getImageSize(media, 'evil')).toEqual({ url: `${U}/photo.jpg`, width: 2000, height: 1000 });
  expect(getImageSize({ id: 1, source_url: 'javascript:x' })).toBeUndefined();
  expect(getImageSize(undefined)).toBeUndefined();
});

test('WpImage renders a responsive, lazy image with a sanitized caption', () => {
  const { container } = render(<WpImage image={media} className="pic" />);
  const img = container.querySelector('img')!;
  expect(img.getAttribute('src')).toBe(`${U}/photo-1024x512.jpg`);
  expect(img.getAttribute('srcset')).toContain('2000w');
  expect(img.getAttribute('sizes')).toBe('(max-width: 1024px) 100vw, 1024px');
  expect(img.getAttribute('width')).toBe('1024');
  expect(img.getAttribute('height')).toBe('512');
  expect(img.getAttribute('alt')).toBe('A photo');
  expect(img.getAttribute('loading')).toBe('lazy');
  expect(container.querySelector('figcaption')!.innerHTML).toBe('<p>Nice </p>');
  expect(container.querySelector('figure')!.className).toBe('pic');
});

test('WpImage options: priority, size, sizes, alt, no caption', () => {
  const { container } = render(
    <WpImage
      image={media}
      priority
      size="full"
      sizes="50vw"
      alt="Custom"
      caption={false}
      imgClassName="img"
      maxWidth={1024}
    />
  );
  const img = container.querySelector('img')!;
  expect(img.getAttribute('src')).toBe(`${U}/photo.jpg`);
  expect(img.getAttribute('sizes')).toBe('50vw');
  expect(img.getAttribute('srcset')).not.toContain('2000w');
  expect(img.getAttribute('loading')).toBe('eager');
  expect(img.getAttribute('fetchpriority')).toBe('high');
  expect(img.getAttribute('alt')).toBe('Custom');
  expect(img.className).toBe('img');
  expect(container.querySelector('figcaption')).toBeNull();
});

test('WpImage without generated sizes renders a plain image', () => {
  const { container } = render(<WpImage image={{ id: 1, source_url: `${U}/a.jpg` }} />);
  const img = container.querySelector('img')!;
  expect(img.getAttribute('srcset')).toBeNull();
  expect(img.getAttribute('sizes')).toBeNull();
});
