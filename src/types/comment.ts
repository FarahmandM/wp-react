export interface WpComment {
  id: number;
  post: number;
  parent: number;
  author: number;
  author_name: string;
  author_url?: string;
  date: string;
  date_gmt: string;
  content: { rendered: string };
  link: string;
  status: 'approved' | 'hold' | 'spam' | 'trash' | (string & {});
  author_avatar_urls?: Record<string, string>;
  [key: string]: unknown;
}

export interface WpCreateCommentInput {
  post: number;
  content: string;
  parent?: number;
  /** Needed for anonymous comments (which WordPress only allows if the site enables them). */
  author_name?: string;
  author_email?: string;
  author_url?: string;
}
