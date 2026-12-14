---
title: Responsive images
description: 'WpImage renders WordPress media with srcset, sizes, width and height generated from the image sizes WordPress creates.'
---

# Responsive images

WordPress creates several sizes of every uploaded image (`thumbnail`, `medium`, `medium_large`, `large`, `full`, and
those your theme adds). `<WpImage>` turns them into `srcset`, so the browser downloads the smallest file that fits.

```tsx
import { useMedia, WpImage } from 'wp-react';

function Gallery() {
  const { data: media } = useMedia({ per_page: 12 });
  return (
    <div className="grid">
      {media?.map((m) => (
        <WpImage key={m.id} image={m} sizes="(max-width: 600px) 100vw, 33vw" />
      ))}
    </div>
  );
}
```

It renders:

- `src` from the `size` you choose (default `large`, else the original), and `width` / `height` of that size, so the
  page does not jump while the image loads.
- `srcset` with every size that has the same aspect ratio as the original. Cropped sizes, such as the square
  `thumbnail`, are left out, because the browser treats all `srcset` entries as the same picture.
- `sizes`: yours, or by default `(max-width: Wpx) 100vw, Wpx` with the width of `src`.
- `loading="lazy"` and `decoding="async"`, or with `priority` eager loading and high fetch priority.
- The caption, sanitized, in a `<figcaption>`.

URLs other than http(s) and relative ones are dropped.

## Props

| Prop           | Default        | Description                                                                           |
| -------------- | -------------- | ------------------------------------------------------------------------------------- |
| `image`        |                | A media item from `useMedia`, `/wp/v2/media/<id>` or `_embedded['wp:featuredmedia']`. |
| `size`         | `large`        | The size for `src`: `thumbnail`, `medium`, `large`, `full` or a theme size.           |
| `sizes`        | width of `src` | The `sizes` attribute: how wide the image is shown.                                   |
| `maxWidth`     |                | Leave sizes wider than this out of `srcset`.                                          |
| `priority`     | `false`        | For the main image of a page (LCP): eager loading and `fetchpriority="high"`.         |
| `alt`          | `alt_text`     | Override the alt text.                                                                |
| `caption`      | `true`         | Show the caption.                                                                     |
| `className`    |                | Class of the `<figure>`.                                                              |
| `imgClassName` |                | Class of the `<img>`.                                                                 |

## Featured images

Request posts with `_embed` and pass the embedded media:

```tsx
const { posts } = usePosts({ _embed: 'wp:featuredmedia' });

const media = post._embedded?.['wp:featuredmedia']?.[0];
{
  media && <WpImage image={media} size="medium_large" priority />;
}
```

## Without the component

`getImageSrcSet`, `getImageSize` and `getImageCandidates` are exported from `wp-react` and `wp-react/server`, e.g. for
`next/image` or an `<img>` you render yourself:

```ts
import { getImageSize, getImageSrcSet } from 'wp-react/server';

const { source_url, width, height } = getImageSize(media, 'large');
const srcSet = getImageSrcSet(media, { maxWidth: 1600 }); // undefined with fewer than 2 sizes
```
