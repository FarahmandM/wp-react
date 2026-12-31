import { useCallback, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { WpMedia } from '@models/components/WpMedia';
import { useRestClient } from '@components/providers/WpConfigProvider';
import { isValidId } from '@queries';

export interface UploadMediaVariables {
  /** The file, e.g. from `<input type="file">`. A `Blob` also needs a `fileName`. */
  file: File | Blob;
  /** Name in the media library, with its extension: WordPress checks the type by it. */
  fileName?: string;
  title?: string;
  /** Alternative text for screen readers. */
  alt?: string;
  caption?: string;
  description?: string;
  /** Attach the file to this post. To make it the featured image, set `featured_media` instead. */
  postId?: number;
  /** Progress of this upload in percent (0–100). */
  onProgress?: (percent: number) => void;
}

/**
 * Uploads a file to the media library (needs a logged-in user who may upload files). Returns the
 * React Query mutation plus the `progress` in percent and `cancel()`.
 */
export const useUploadMedia = () => {
  const client = useRestClient();
  const qc = useQueryClient();
  const [progress, setProgress] = useState(0);
  const running = useRef(new Set<AbortController>());

  const mutation = useMutation<WpMedia, Error, UploadMediaVariables>({
    mutationFn: async ({
      file,
      fileName,
      title,
      alt,
      caption,
      description,
      postId,
      onProgress,
    }) => {
      const name = fileName || (file as File).name;
      if (!name) throw new Error('wp-react: a Blob needs a fileName, e.g. "photo.jpg"');
      if (postId !== undefined && !isValidId(postId)) throw new Error('wp-react: invalid post id');

      const form = new FormData();
      const fields = { title, alt_text: alt, caption, description, post: postId };
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined) form.append(key, String(value));
      }
      form.append('file', file, name);

      const report = (percent: number) => {
        setProgress(percent);
        onProgress?.(percent);
      };
      const controller = new AbortController();
      running.current.add(controller);
      report(0);
      try {
        const media = await client.post<WpMedia>('/wp/v2/media', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 0, // the client's timeout is meant for small requests
          signal: controller.signal,
          onUploadProgress: ({ loaded, total }) => {
            // 100 is reported when WordPress has answered: it still has to create the image sizes.
            if (total) report(Math.min(99, Math.floor((loaded / total) * 100)));
          },
        });
        report(100);
        return media;
      } finally {
        running.current.delete(controller);
      }
    },
    onSuccess: async () => {
      await Promise.all(
        [['wp-media'], ['wp-collection', 'wp/v2', 'media']].map((queryKey) =>
          qc.invalidateQueries({ queryKey })
        )
      );
    },
  });

  /** Stops running uploads. They fail with an error whose `code` is `ERR_CANCELED`. */
  const cancel = useCallback(() => running.current.forEach((c) => c.abort()), []);

  return { ...mutation, progress, cancel };
};
