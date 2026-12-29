// @vitest-environment jsdom

import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import React from 'react';

import useQueryClientConfig from 'lib/api/useQueryClientConfig';
import * as txMock from 'mocks/txs/tx';
import { GET_BLOCK_WITH_TRANSACTIONS, GET_TRANSACTION } from 'stubs/RPC';
import useTxsRefreshError from 'ui/txs/useTxsRefreshError';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from 'vitest/lib';

import type { BlockQuery } from './useBlockQuery';
import useBlockTxsQuery from './useBlockTxsQuery';

const { getBlock, getPage } = vi.hoisted(() => ({ getBlock: vi.fn(), getPage: vi.fn() }));

vi.mock('lib/web3/client', () => ({ publicClient: { getBlock } }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({ 'default': getPage }));

const QueryWrapper = ({ children }: { children: React.ReactNode }) => {
  const client = useQueryClientConfig();
  return <QueryClientProvider client={ client }>{ children }</QueryClientProvider>;
};

afterEach(cleanup);

it('replaces a block on refresh and retains its latest transactions on RPC rate limiting', async() => {
  getPage.mockReturnValue({ isError: true, isPlaceholderData: false, errorUpdateCount: 1, pagination: {} });
  const first = Promise.withResolvers<typeof GET_BLOCK_WITH_TRANSACTIONS>();
  const updated = { ...GET_TRANSACTION, hash: '0x1234' };
  getBlock.mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({ ...GET_BLOCK_WITH_TRANSACTIONS, transactions: [ updated ] })
    .mockRejectedValueOnce({ status: 429 });
  const blockQuery = { isDegradedData: true, isPlaceholderData: false } as BlockQuery;
  const { result } = renderHook(() => useBlockTxsQuery({ heightOrHash: '1', blockQuery, tab: 'txs' }), { wrapper: QueryWrapper });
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
  expect(result.current.error?.status).toBe(429);
  expect(result.current.data?.items.map((tx) => tx.hash)).toEqual([ updated.hash ]);
});

const startFallback = async(status: number) => {
  const page = { data: { items: [ txMock.base ] }, dataUpdatedAt: 1, isPlaceholderData: false, pagination: {} };
  getPage.mockReturnValue({ ...page, isError: false, errorUpdateCount: 0 });
  const request = Promise.withResolvers<typeof GET_BLOCK_WITH_TRANSACTIONS>();
  getBlock.mockReturnValueOnce(request.promise);
  const blockQuery = { isDegradedData: false, isPlaceholderData: false } as BlockQuery;
  const { result, rerender } = renderHook(() => {
    const query = useBlockTxsQuery({ heightOrHash: '1', blockQuery, tab: 'txs' });
    return { query, client: useQueryClient(), isRefreshError: useTxsRefreshError(query) };
  }, { wrapper: QueryWrapper });
  expect(result.current.query.data).toBe(page.data);

  getPage.mockReturnValue({ ...page, isError: true, error: { status }, errorUpdateCount: 1 });
  rerender();
  const key = [ 'RPC', 'block_txs', { heightOrHash: '1' } ];
  await waitFor(() => expect(result.current.client.isFetching({ queryKey: key })).toBe(1));
  return { result, page, request, rerender, key };
};

it('replaces a cached API page once the node responds with real transactions', async() => {
  const { result, page, request } = await startFallback(500);
  expect(result.current.query.data).toBe(page.data);
  request.resolve({ ...GET_BLOCK_WITH_TRANSACTIONS, transactions: [ GET_TRANSACTION ] });
  await waitFor(() => expect(result.current.query.isDegradedData).toBe(true));
  expect(result.current.query.data?.items.map((tx) => tx.hash)).toEqual([ GET_TRANSACTION.hash ]);
  expect(result.current.isRefreshError).toBe(false);
});

it.each([
  { status: 500, keepRows: true },
  { status: 401, keepRows: false },
  { status: 403, keepRows: false },
])('handles API $status then another failed poll while the RPC lookup is pending', async({ status, keepRows }) => {
  const { result, page, request, rerender, key } = await startFallback(status);
  getPage.mockReturnValue({ ...page, isError: true, error: { status: 400 }, errorUpdateCount: 2 });
  rerender();
  request.reject(new Error('No answer'));
  await waitFor(() => expect(result.current.client.getQueryData(key)).toBeNull());
  await waitFor(() => expect(result.current.query.isDegradedData).toBe(false));
  expect(result.current.query.data).toBe(page.data);
  expect(result.current.isRefreshError).toBe(keepRows);
});
