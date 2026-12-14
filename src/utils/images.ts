import type { WpMedia, WpMediaSize } from '@models/components/WpMedia';
import { safeUrl } from './sanitize';

export interface ImageCandidate {
  url: string;
  width: number;
  height?: number;
  name: string;
}

/**
 * All usable widths of a WordPress image (its generated sizes plus the original), with safe
 * URLs only, sorted from narrowest to widest and one entry per width.
 */
export const getImageCandidates = (media: WpMedia | null | undefined): ImageCandidate[] => {
  if (!media) return [];
  const sizes: Array<[string, Partial<WpMediaSize> | undefined]> = Object.entries(
    media.media_details?.sizes ?? {}
  );
  const details = media.media_details;
  if (details?.width) {
    sizes.push([
      'full',
      { source_url: media.source_url, width: details.width, height: details.height },
    ]);
  }
  const byWidth = new Map<number, ImageCandidate>();
  for (const [name, size] of sizes) {
    const url = safeUrl(size?.source_url);
    const width = Number(size?.width);
    if (!url || !Number.isFinite(width) || width <= 0) continue;
    // Cropped sizes (e.g. a 150x150 thumbnail) change the aspect ratio: leave them out of srcset.
    if (details?.width && details.height && size?.height) {
      const ratio = details.width / details.height;
      const sizeRatio = width / Number(size.height);
      if (Math.abs(ratio - sizeRatio) / ratio > 0.02) continue;
    }
    if (!byWidth.has(width) || name === 'full') {
      byWidth.set(width, { url, width, height: Number(size?.height) || undefined, name });
    }
  }
  return [...byWidth.values()].sort((a, b) => a.width - b.width);
};

/**
 * A `srcset` value built from WordPress's image sizes, e.g.
 * `"…-300x200.jpg 300w, …-1024x683.jpg 1024w, ….jpg 2000w"`.
 * Sizes wider than `maxWidth` are left out.
 */
export const getImageSrcSet = (
  media: WpMedia | null | undefined,
  { maxWidth }: { maxWidth?: number } = {}
): string | undefined => {
  const candidates = getImageCandidates(media).filter((c) => !maxWidth || c.width <= maxWidth);
  return candidates.length > 1
    ? candidates.map((c) => `${c.url} ${c.width}w`).join(', ')
    : undefined;
};

/** A named size (`thumbnail`, `medium`, `large`, `full`, …), falling back to the original. */
export const getImageSize = (
  media: WpMedia | null | undefined,
  size = 'full'
): { url: string; width?: number; height?: number } | undefined => {
  if (!media) return undefined;
  const named = media.media_details?.sizes?.[size];
  const url = safeUrl(named?.source_url);
  if (named && url) return { url, width: named.width, height: named.height };
  const original = safeUrl(media.source_url);
  return original
    ? { url: original, width: media.media_details?.width, height: media.media_details?.height }
    : undefined;
};
