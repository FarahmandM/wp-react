import React, { useMemo } from 'react';
import type { WpMedia } from '@models/components/WpMedia';
import { sanitizeHtml } from '@utils/sanitize';
import { getImageSize, getImageSrcSet } from '@utils/images';

/** React 19 knows `fetchPriority`; React 18 passes the lowercase DOM attribute through. */
const HIGH_PRIORITY = (
  React.version.startsWith('18') ? { fetchpriority: 'high' } : { fetchPriority: 'high' }
) as React.ImgHTMLAttributes<HTMLImageElement>;

export interface WpImageProps {
  /** A media item (`useMedia`, `/wp/v2/media/<id>`, or a post's `_embedded['wp:featuredmedia'][0]`). */
  image: WpMedia;
  className?: string;
  /**
   * The `sizes` attribute: how wide the image is shown. Default: the image's own width,
   * capped at the viewport (`(max-width: 1024px) 100vw, 1024px`), like WordPress.
   */
  sizes?: string;
  /** The size used for `src` (and as the fallback): `thumbnail`, `medium`, `large`, `full`… Default `large`. */
  size?: string;
  /** Leave sizes wider than this out of `srcset`. */
  maxWidth?: number;
  /** Load at once and with high priority (e.g. a hero image). Default false: lazy loading. */
  priority?: boolean;
  /** Override the alt text. Default: the media item's alt text. */
  alt?: string;
  /** Show the sanitized caption in a `<figcaption>`. Default true. */
  caption?: boolean;
  /** Class name of the `<img>`. */
  imgClassName?: string;
}

/**
 * A responsive WordPress image: `srcset` from the generated sizes, `width`/`height` to avoid
 * layout shift, lazy loading and a sanitized caption.
 */
export const WpImage: React.FC<WpImageProps> = ({
  image,
  className,
  sizes,
  size = 'large',
  maxWidth,
  priority = false,
  alt,
  caption: showCaption = true,
  imgClassName,
}) => {
  const main = getImageSize(image, size);
  const srcSet = useMemo(() => getImageSrcSet(image, { maxWidth }), [image, maxWidth]);
  const caption = useMemo(
    () => (showCaption && image.caption?.rendered ? sanitizeHtml(image.caption.rendered) : ''),
    [showCaption, image.caption?.rendered]
  );
  const width = main?.width;

  return (
    <figure className={className}>
      {main && (
        <img
          src={main.url}
          srcSet={srcSet}
          sizes={
            srcSet
              ? (sizes ?? (width ? `(max-width: ${width}px) 100vw, ${width}px` : '100vw'))
              : undefined
          }
          width={width}
          height={main.height}
          alt={alt ?? image.alt_text ?? ''}
          className={imgClassName}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          {...(priority ? HIGH_PRIORITY : {})}
        />
      )}
      {caption && <figcaption dangerouslySetInnerHTML={{ __html: caption }} />}
    </figure>
  );
};
