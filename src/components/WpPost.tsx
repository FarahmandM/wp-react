import React, { useEffect, useMemo } from 'react';
import { sanitizeHtml } from '@utils/sanitize';
import { WpPostProps } from '@models/components/WpPost';

export const WpPost: React.FC<WpPostProps> = ({ post, className, onPostLoaded }) => {
  useEffect(() => {
    onPostLoaded?.(post);
  }, [post, onPostLoaded]);

  const title = useMemo(() => sanitizeHtml(post?.title?.rendered), [post?.title?.rendered]);
  const content = useMemo(() => sanitizeHtml(post?.content?.rendered), [post?.content?.rendered]);

  return (
    <article className={className}>
      <h2 dangerouslySetInnerHTML={{ __html: title }} />
      <div dangerouslySetInnerHTML={{ __html: content }} />
    </article>
  );
};
