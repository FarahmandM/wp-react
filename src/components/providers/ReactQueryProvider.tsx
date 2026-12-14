import React, { lazy, ReactNode, Suspense, useState } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  HydrationBoundary,
  DehydratedState,
} from '@tanstack/react-query';
import { readEnv } from '@utils/env';

declare const process: { env: Record<string, string | undefined> };
import { getConfig } from '@core/config';

// Loaded only when enabled, so the devtools never end up in a production bundle's main chunk.
const ReactQueryDevtools = lazy(() =>
  import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools }))
);

interface ReactQueryProviderProps {
  children: ReactNode;
  dehydratedState?: DehydratedState;
  enableDevtools?: boolean;
  /** Use your own QueryClient instead of the default one. */
  client?: QueryClient;
}

const statusOf = (error: unknown): number | undefined => {
  const e = error as { status?: number; response?: { status?: number } } | null;
  return e?.status ?? e?.response?.status;
};

export const createWpQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: getConfig().cacheTtl ?? 5 * 60 * 1000,
        gcTime: 15 * 60 * 1000,
        retry: (failureCount, error) => {
          const status = statusOf(error);
          // Client errors won't succeed on retry (except timeouts and rate limits).
          if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
            return false;
          }
          return failureCount < 3;
        },
        refetchOnWindowFocus: false,
      },
    },
  });

export const ReactQueryProvider = ({
  children,
  dehydratedState,
  enableDevtools = readEnv(() => {
    return process.env.NODE_ENV;
  }) === 'development',
  client,
}: ReactQueryProviderProps) => {
  const [queryClient] = useState(() => client ?? createWpQueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <HydrationBoundary state={dehydratedState}>
        {children}
        {enableDevtools && (
          <Suspense fallback={null}>
            <ReactQueryDevtools initialIsOpen={false} />
          </Suspense>
        )}
      </HydrationBoundary>
    </QueryClientProvider>
  );
};
