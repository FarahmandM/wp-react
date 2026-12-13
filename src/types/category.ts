/** A taxonomy term (category, tag or custom taxonomy) from `/wp/v2/<taxonomy>`. */
export interface WpTerm {
  id: number;
  name: string;
  slug: string;
  taxonomy: string;
  description?: string;
  count?: number;
  parent?: number;
  link?: string;
  [key: string]: unknown;
}

/** A category term. */
export type WpCategory = WpTerm;
