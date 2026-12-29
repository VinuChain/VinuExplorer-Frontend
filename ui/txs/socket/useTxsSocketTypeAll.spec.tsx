// @vitest-environment jsdom

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from 'vitest/lib';

import useTxsSocketTypeAll from './useTxsSocketTypeAll';

const { socket } = vi.hoisted(() => ({ socket: { handler: (() => {}) as (message: unknown) => void } }));

vi.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }));
vi.mock('lib/socket/useSocketChannel', () => ({ 'default': () => undefined }));
vi.mock('lib/socket/useSocketMessage', () => ({
  'default': ({ handler }: { handler: (message: unknown) => void }) => {
    socket.handler = handler;
  },
}));

const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

// The counter goes up one step per render, so give React a chance to render between steps.
const settle = async() => {
  for (let i = 0; i < 20; i++) {
    await wait(100);
  }
};

describe('useTxsSocketTypeAll', () => {
  const requests: Array<{ resolve: (data: string) => void; reject: (error: Error) => void }> = [];

  const setup = async(announceDuringStart = 0) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={ client }>{ children }</QueryClientProvider>;
    const { result } = renderHook(() => {
      useQuery({
        queryKey: [ 'general:txs_validated' ],
        queryFn: () => new Promise<string>((resolve, reject) => requests.push({ resolve, reject })),
      });
      return useTxsSocketTypeAll({ type: 'txs_validated' });
    }, { wrapper });
    await wait();
    requests.at(-1)?.resolve('first page');
    await wait(10);

    act(() => socket.handler({ transaction: 5 }));
    await settle();
    expect(result.current.num).toBe(5);

    act(() => {
      result.current.refetch?.();
      if (announceDuringStart) {
        socket.handler({ transaction: announceDuringStart });
      }
    });
    await wait(10);
    return result;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    requests.length = 0;
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('starts over once a refresh has loaded the announced transactions', async() => {
    const result = await setup();
    requests.at(-1)?.resolve('new page');
    await settle();
    expect(result.current.num).toBe(0);
  });

  it('counts arrivals between a refresh request and its first render', async() => {
    const result = await setup(2);
    requests.at(-1)?.resolve('new page');
    await settle();
    expect(result.current.num).toBe(2);
  });

  it('keeps only the transactions announced during the refresh', async() => {
    const result = await setup();
    act(() => socket.handler({ transaction: 1 }));
    await settle();
    requests.at(-1)?.resolve('new page');
    await settle();
    expect(result.current.num).toBe(1);
  });

  it('starts over when the user asks again while a refresh is running', async() => {
    const result = await setup();
    act(() => socket.handler({ transaction: 2 }));
    await settle();
    act(() => result.current.refetch?.());
    await wait(10);
    expect(requests).toHaveLength(3);
    requests[1].resolve('superseded page');
    await settle();
    expect(result.current.num).toBe(7);
    requests[2].resolve('new page');
    await settle();
    expect(result.current.num).toBe(0);
  });

  it('keeps the count when the refresh fails', async() => {
    const result = await setup();
    requests.at(-1)?.reject(new Error('Server error'));
    await settle();
    expect(result.current.num).toBe(5);
  });
});
