/** The `yoast_head_json` object Yoast SEO adds to REST responses (fields used by wp-react). */
export interface YoastHeadJson {
  title?: string;
  description?: string;
  canonical?: string;
  robots?: Record<string, string | undefined>;
  og_locale?: string;
  og_type?: string;
  og_title?: string;
  og_description?: string;
  og_url?: string;
  og_site_name?: string;
  og_image?: Array<{ url: string; width?: number; height?: number; type?: string; alt?: string }>;
  article_published_time?: string;
  article_modified_time?: string;
  twitter_card?: string;
  twitter_title?: string;
  twitter_description?: string;
  twitter_image?: string;
  twitter_site?: string;
  schema?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface WpSeoImage {
  url: string;
  width?: number;
  height?: number;
  alt?: string;
  type?: string;
}

/** SEO metadata normalized from Yoast SEO, Rank Math or the post itself. */
export interface WpSeo {
  title?: string;
  description?: string;
  canonical?: string;
  robots: { index: boolean; follow: boolean };
  openGraph: {
    title?: string;
    description?: string;
    url?: string;
    type?: string;
    siteName?: string;
    locale?: string;
    images: WpSeoImage[];
    publishedTime?: string;
    modifiedTime?: string;
  };
  twitter: {
    card?: string;
    title?: string;
    description?: string;
    image?: string;
    site?: string;
  };
  /** JSON-LD structured data (schema.org), if the SEO plugin provides it. */
  jsonLd: Record<string, unknown>[];
  /** Where the data came from. */
  source: 'yoast' | 'rankmath' | 'fallback';
}
