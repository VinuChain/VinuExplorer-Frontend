// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';

import { expect, it, vi } from 'vitest';

import type { BlockQuery } from './useBlockQuery';
import useBlockTxsQuery from './useBlockTxsQuery';

const { getBlock } = vi.hoisted(() => ({ getBlock: vi.fn() }));

vi.mock('lib/web3/client', () => ({ publicClient: { getBlock } }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({
  'default': () => ({ isError: true, isPlaceholderData: false, errorUpdateCount: 1, pagination: {} }),
}));

const client = new QueryClient();
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={ client }>{ children }</QueryClientProvider>;

it('reloads the block when the list is refreshed while it comes from the node', async() => {
  getBlock.mockResolvedValue({ number: BigInt(1), transactions: [] });
  const blockQuery = { isDegradedData: true, isPlaceholderData: false } as BlockQuery;
  const { result } = renderHook(() => useBlockTxsQuery({ heightOrHash: '1', blockQuery, tab: 'txs' }), { wrapper });
  await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
  expect(getBlock).toHaveBeenCalledTimes(1);

  result.current.pagination.resetPage();
  await waitFor(() => expect(getBlock).toHaveBeenCalledTimes(2));
});

it('keeps the list when a refresh from the node fails', async() => {
  getBlock.mockReset().mockResolvedValueOnce({ number: BigInt(2), transactions: [] }).mockRejectedValue(new Error('No answer'));
  const blockQuery = { isDegradedData: true, isPlaceholderData: false } as BlockQuery;
  const { result } = renderHook(() => useBlockTxsQuery({ heightOrHash: '2', blockQuery, tab: 'txs' }), { wrapper });
  await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));

  result.current.pagination.resetPage();
  await waitFor(() => expect(getBlock).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(result.current.isFetching).toBe(false));
  expect(result.current.isDegradedData).toBe(true);
  expect(result.current.data?.items).toEqual([]);
});
