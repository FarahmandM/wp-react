import { WpUser } from './user';
import type { YoastHeadJson } from './seo';

interface WpPostBase {
  id: number;
  date: string;
  date_gmt: string;
  modified: string;
  modified_gmt: string;
}

interface WpPost extends WpPostBase {
  title: { rendered: string };
  content: { rendered: string; protected?: boolean };
  excerpt: { rendered: string; protected?: boolean };
  slug: string;
  status: 'publish' | 'draft' | 'future' | 'pending' | 'private' | 'trash' | (string & {});
  type: 'post' | 'page' | (string & {});
  link: string;
  author?: number;
  featured_media?: number;
  parent?: number;
  menu_order?: number;
  categories?: number[];
  tags?: number[];
  /** Added by Yoast SEO. Use `getSeo(post)` to read it. */
  yoast_head_json?: YoastHeadJson;
  /** Advanced Custom Fields, when exposed to REST. */
  acf?: Record<string, unknown>;
  _embedded?: {
    author?: WpUser[];
    'wp:featuredmedia'?: Array<{ id: number; source_url: string; alt_text?: string }>;
    'wp:term'?: Array<Array<{ id: number; name: string; slug: string; taxonomy: string }>>;
  };
  [key: string]: unknown;
}

export type { WpPost };
