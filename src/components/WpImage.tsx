import React, { useMemo } from 'react';
import { safeUrl, sanitizeHtml } from '@utils/sanitize';

interface WpImageProps {
  image: {
    id: number;
    source_url: string;
    alt_text?: string;
    caption?: { rendered: string };
  };
  className?: string;
  sizes?: string;
}

export const WpImage: React.FC<WpImageProps> = ({ image, className, sizes }) => {
  const src = safeUrl(image.source_url);
  const caption = useMemo(
    () => (image.caption?.rendered ? sanitizeHtml(image.caption.rendered) : ''),
    [image.caption?.rendered]
  );

  return (
    <figure className={className}>
      {src && <img src={src} alt={image.alt_text || ''} sizes={sizes} loading="lazy" />}
      {caption && <figcaption dangerouslySetInnerHTML={{ __html: caption }} />}
    </figure>
  );
};
