import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WpConfigProvider } from '@components/providers/WpConfigProvider';
import { WpAuthProvider } from '@components/providers/WpAuthProvider';
import type { WpConfig } from '@models/config';

export const SITE = 'https://test.wp.site';
export const REST = `${SITE}/wp-json`;

export const createTestQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

export function createWrapper(
  config: Partial<WpConfig> = {},
  queryClient: QueryClient = createTestQueryClient()
) {
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <WpConfigProvider config={{ restUrl: REST, ...config }} loadEnvDefaults={false}>
      <QueryClientProvider client={queryClient}>
        <WpAuthProvider>{children}</WpAuthProvider>
      </QueryClientProvider>
    </WpConfigProvider>
  );
  return Wrapper;
}

export const wrapper = createWrapper();
