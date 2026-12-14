import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { WpSearchResult } from '@models/search';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { searchQuery, type WpSearchType } from '@queries';
import { useDebouncedValue } from './useDebouncedValue';

export interface UseSearchOptions {
  /** `post` (default; any searchable post type), `term` or `post-format`. */
  type?: WpSearchType;
  /** Limit to post types or taxonomies, e.g. `'page'` or `['post', 'product']`. */
  subtype?: string | string[];
  /** Results per page (WordPress default 10, max 100). */
  perPage?: number;
  page?: number;
  /** Wait this long after the last keystroke before searching. Default 300 ms. */
  debounce?: number;
  /** Do not search for shorter terms. Default 2 characters. */
  minLength?: number;
  /** Any other query parameters, e.g. `{ _embed: true }` for full posts. */
  params?: Record<string, any>;
  enabled?: boolean;
}

export interface UseSearchResult {
  results: WpSearchResult[];
  totalItems?: number;
  totalPages?: number;
  /** The trimmed term that the shown results are for. */
  searchedTerm: string;
  /** True while waiting for the user to stop typing. */
  isDebouncing: boolean;
  /** True during the first search for a term (no results to show yet). */
  isLoading: boolean;
  /** True during any request, including when previous results are still shown. */
  isFetching: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Site search with debouncing, e.g. for a search box:
 * `const { results, isFetching } = useSearch(input, { subtype: ['post', 'page'] })`.
 * While a new term loads, the previous results stay visible.
 */
export const useSearch = (term: string, options: UseSearchOptions = {}): UseSearchResult => {
  const {
    type,
    subtype,
    perPage,
    page,
    debounce = 300,
    minLength = 2,
    params,
    enabled = true,
  } = options;
  const { restUrl } = useWpConfig();
  const client = useRestClient();
  const trimmed = term.trim();
  const debounced = useDebouncedValue(trimmed, debounce);
  const active = enabled && !!restUrl && debounced.length >= minLength;

  const query = useQuery({
    ...searchQuery(client, debounced, {
      ...params,
      type,
      subtype,
      ...(perPage !== undefined ? { per_page: perPage } : {}),
      ...(page !== undefined ? { page } : {}),
    }),
    enabled: active,
    placeholderData: keepPreviousData,
  });

  const hasResults = active;
  return {
    results: hasResults ? (query.data?.items ?? []) : [],
    totalItems: hasResults ? query.data?.totalItems : undefined,
    totalPages: hasResults ? query.data?.totalPages : undefined,
    searchedTerm: active ? debounced : '',
    isDebouncing: trimmed !== debounced && trimmed.length >= minLength,
    isLoading: active && query.isLoading,
    isFetching: active && query.isFetching,
    error: active ? (query.error ?? null) : null,
    refetch: query.refetch,
  };
};
