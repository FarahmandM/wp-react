---
title: useUploadMedia
description: 'useUploadMedia hook reference: upload files to the WordPress media library with progress and cancel.'
---

# useUploadMedia

Uploads a file to the WordPress media library, with progress. The user has to be logged in and allowed to upload files
(Author or higher).

```tsx
import { useUploadMedia } from 'wp-react';

function UploadImage() {
  const { mutate, progress, cancel, isPending, error, data } = useUploadMedia();

  return (
    <div>
      <input
        type="file"
        accept="image/*"
        disabled={isPending}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) mutate({ file, alt: 'A red bicycle' });
        }}
      />
      {isPending && (
        <p>
          <progress value={progress} max={100} /> <button onClick={cancel}>Cancel</button>
        </p>
      )}
      {error && <p>Upload failed: {error.message}</p>}
      {data && <img src={data.source_url} alt={data.alt_text} />}
    </div>
  );
}
```

## Featured image

Upload first, then set the ID on the post:

```tsx
const upload = useUploadMedia();
const updatePost = useUpdatePost();

const media = await upload.mutateAsync({ file, alt });
await updatePost.mutateAsync({ id: postId, featured_media: media.id });
```

## Variables

| Field         | Type                        | Description                                                                 |
| ------------- | --------------------------- | --------------------------------------------------------------------------- |
| `file`        | `File \| Blob`              | The file                                                                    |
| `fileName`    | `string`                    | Name with extension. Default: the name of the `File`. Required for a `Blob` |
| `alt`         | `string`                    | Alternative text for screen readers                                         |
| `title`       | `string`                    | Title in the media library                                                  |
| `caption`     | `string`                    | Caption                                                                     |
| `description` | `string`                    | Description                                                                 |
| `postId`      | `number`                    | Attach the file to this post                                                |
| `onProgress`  | `(percent: number) => void` | Progress of this upload, 0–100                                              |

## Return Value

The TanStack Query mutation (`mutate`, `mutateAsync`, `isPending`, `error`, `data`, …) plus:

| Property   | Type         | Description                                                                   |
| ---------- | ------------ | ----------------------------------------------------------------------------- |
| `progress` | `number`     | Percent, 0–100. It stays at 99 while WordPress creates the image sizes        |
| `cancel`   | `() => void` | Stops running uploads. They fail with an error whose `code` is `ERR_CANCELED` |

`progress` belongs to the upload that reported last. To upload several files at once, use `onProgress` for each.

Uploads have no timeout, unlike other requests. Lists from `useMedia` are refreshed after an upload.

## Limits

WordPress decides which file types and sizes are allowed (**Media → Add New** shows the maximum size). A file it refuses
fails with its message, e.g. "Sorry, you are not allowed to upload this file type."
