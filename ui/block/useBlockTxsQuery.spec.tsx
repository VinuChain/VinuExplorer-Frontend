// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

import { GET_BLOCK_WITH_TRANSACTIONS, GET_TRANSACTION } from 'stubs/RPC';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from 'vitest/lib';

import type { BlockQuery } from './useBlockQuery';
import useBlockTxsQuery from './useBlockTxsQuery';

const { getBlock } = vi.hoisted(() => ({ getBlock: vi.fn() }));

vi.mock('lib/web3/client', () => ({ publicClient: { getBlock } }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({
  'default': () => ({ isError: true, isPlaceholderData: false, errorUpdateCount: 1, pagination: {} }),
}));

afterEach(cleanup);

it('replaces a block on refresh and retains its latest transactions on failure', async() => {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={ client }>{ children }</QueryClientProvider>;
  const first = Promise.withResolvers<typeof GET_BLOCK_WITH_TRANSACTIONS>();
  const updated = { ...GET_TRANSACTION, hash: '0x1234' };
  getBlock.mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({ ...GET_BLOCK_WITH_TRANSACTIONS, transactions: [ updated ] })
    .mockRejectedValueOnce(new Error('No answer'));
  const blockQuery = { isDegradedData: true, isPlaceholderData: false } as BlockQuery;
  const { result } = renderHook(() => useBlockTxsQuery({ heightOrHash: '1', blockQuery, tab: 'txs' }), { wrapper });
  expect(result.current.pagination.isLoading).toBe(true);

  first.resolve({ ...GET_BLOCK_WITH_TRANSACTIONS, transactions: [ GET_TRANSACTION ] });
  await waitFor(() => expect(result.current.pagination.isLoading).toBe(false));
  expect(result.current.data?.items.map((tx) => tx.hash)).toEqual([ GET_TRANSACTION.hash ]);

  await act(async() => {
    await result.current.pagination.resetPage();
  });
  await waitFor(() => expect(result.current.data?.items.map((tx) => tx.hash)).toEqual([ updated.hash ]));

  await act(async() => {
    await result.current.pagination.resetPage();
  });
  expect(getBlock).toHaveBeenCalledTimes(3);
  await waitFor(() => expect(result.current.isFetching).toBe(false));
  expect(result.current.isDegradedData).toBe(true);
  expect(result.current.isError).toBe(true);
  expect(result.current.data?.items.map((tx) => tx.hash)).toEqual([ updated.hash ]);
});
