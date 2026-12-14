/** One generated size of an image, from `media_details.sizes`. */
interface WpMediaSize {
  file?: string;
  width: number;
  height: number;
  mime_type?: string;
  source_url: string;
}

interface WpMedia {
  id: number;
  source_url: string;
  alt_text?: string;
  caption?: { rendered: string };
  mime_type?: string;
  media_type?: 'image' | 'file' | (string & {});
  media_details?: {
    width?: number;
    height?: number;
    file?: string;
    /** WordPress's generated sizes: `thumbnail`, `medium`, `medium_large`, `large`, `full`, custom sizes… */
    sizes?: Record<string, WpMediaSize>;
    [key: string]: unknown;
  };
  [key: string]: any;
}

export type { WpMedia, WpMediaSize };
