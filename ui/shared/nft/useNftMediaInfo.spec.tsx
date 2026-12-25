// @vitest-environment jsdom

import type { QueryClient } from '@tanstack/react-query';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

import type { TokenInstance } from 'types/api/token';

import useQueryClientConfig from 'lib/api/useQueryClientConfig';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from 'vitest/lib';

import useNftMediaInfo from './useNftMediaInfo';

const NFT: TokenInstance = {
  is_unique: true,
  id: '1',
  holder_address_hash: null,
  image_url: 'https://media.example/ipfs/cid',
  animation_url: null,
  external_app_url: null,
  metadata: null,
  owner: null,
  thumbnails: null,
};

const IMAGE = [ { src: NFT.image_url, mediaType: 'image', transport: 'http' } ];

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const fetchStub = vi.fn<Fetch>();

const answerImage: Fetch = () => Promise.resolve(new Response('{"type":"image"}'));
const answerBusy: Fetch = () => Promise.resolve(new Response('{}', { status: 503 }));

// a check that runs until the browser cancels it
const answerNever: Fetch = (_url, init) => new Promise((_resolve, reject) => {
  init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
});

let queryClient: QueryClient;

function createWrapper() {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>;
  };
}

function mount() {
  return renderHook(() => useNftMediaInfo({ data: NFT, size: 'md', field: 'image_url', isEnabled: true }), { wrapper: createWrapper() });
}

function wait(duration: number) {
  return act(async() => {
    await vi.advanceTimersByTimeAsync(duration);
  });
}

function getSignal(call: number) {
  return fetchStub.mock.calls[call][1]?.signal;
}

describe('useNftMediaInfo()', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
    vi.stubGlobal('fetch', fetchStub);
    fetchStub.mockReset();
    // the settings of the app, its retries included
    queryClient = renderHook(() => useQueryClientConfig()).result.current;
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('asks the server for the type of the media', async() => {
    fetchStub.mockImplementation(answerImage);
    const { result } = mount();
    await wait(10);

    expect(result.current.data).toEqual(IMAGE);
    expect(fetchStub.mock.calls.map(([ url ]) => url)).toEqual([ `/node-api/media-type?url=${ encodeURIComponent(NFT.image_url as string) }` ]);
  });

  it('keeps a known type on the next visit and after the connection was lost', async() => {
    fetchStub.mockImplementation(answerImage);
    const { unmount } = mount();
    await wait(10);
    unmount();

    fetchStub.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')));
    const { result } = mount();
    act(() => onlineManager.setOnline(false));
    act(() => onlineManager.setOnline(true));
    await wait(10);

    expect(result.current.data).toEqual(IMAGE);
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it.each([
    { random: 0, delays: [ 2_000, 4_000 ] },
    { random: 0.5, delays: [ 3_000, 5_000 ] },
  ])('asks a busy server again after $delays ms when the random part is $random', async({ random, delays }) => {
    vi.spyOn(Math, 'random').mockReturnValue(random);
    fetchStub.mockImplementationOnce(answerBusy).mockImplementationOnce(answerBusy).mockImplementation(answerImage);
    const { result } = mount();

    await wait(delays[0] - 1);
    expect(fetchStub).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(fetchStub).toHaveBeenCalledTimes(2);

    await wait(delays[1] - 1);
    expect(fetchStub).toHaveBeenCalledTimes(2);
    expect(result.current.isPending).toBe(true);
    await wait(1);
    expect(fetchStub).toHaveBeenCalledTimes(3);

    await wait(10);
    expect(result.current.data).toEqual(IMAGE);
  });

  it('ends without media when the server stays busy, and asks again on the next visit', async() => {
    fetchStub.mockImplementation(answerBusy);
    const { result, unmount } = mount();
    await wait(60_000);

    // NftMedia shows its placeholder for this
    expect(result.current.isPending).toBe(false);
    expect(result.current.data).toBeUndefined();
    expect(fetchStub).toHaveBeenCalledTimes(3);

    unmount();
    fetchStub.mockImplementation(answerImage);
    const next = mount();
    await wait(10);

    expect(next.result.current.data).toEqual(IMAGE);
    expect(fetchStub).toHaveBeenCalledTimes(4);
  });

  const otherFailures: Array<[ string, Fetch ]> = [
    [ 'an answer without a type', () => Promise.resolve(new Response('{}')) ],
    [ 'an answer that is not JSON', () => Promise.resolve(new Response('<html>', { status: 502 })) ],
    [ 'a failed request', () => Promise.reject(new TypeError('Failed to fetch')) ],
  ];

  it.each(otherFailures)('takes %s as "no type" at once', async(_name, answer) => {
    fetchStub.mockImplementation(answer);
    const { result } = mount();
    await wait(60_000);

    expect(result.current.data).toBeNull();
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('cancels the check when the visitor leaves, and asks again on the next visit', async() => {
    fetchStub.mockImplementation(answerNever);
    const { unmount } = mount();
    await wait(10);
    expect(getSignal(0)?.aborted).toBe(false);

    unmount();
    await wait(60_000);

    expect(getSignal(0)?.aborted).toBe(true);
    expect(fetchStub).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryCache().getAll().map(({ state }) => state)).toMatchObject([ { status: 'pending', fetchStatus: 'idle', data: undefined } ]);

    fetchStub.mockImplementation(answerImage);
    const { result } = mount();
    await wait(10);
    expect(result.current.data).toEqual(IMAGE);
  });

  it('sends no more requests when the visitor leaves between two tries', async() => {
    fetchStub.mockImplementation(answerBusy);
    const { unmount } = mount();
    await wait(10);

    unmount();
    await wait(60_000);

    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it('shares one check between two components, and cancels it only when both are gone', async() => {
    fetchStub.mockImplementation(answerNever);
    const first = mount();
    const second = mount();
    await wait(10);
    expect(fetchStub).toHaveBeenCalledTimes(1);

    first.unmount();
    await wait(10);
    expect(getSignal(0)?.aborted).toBe(false);

    second.unmount();
    await wait(10);
    expect(getSignal(0)?.aborted).toBe(true);
  });

  it('still gives the type to the second component after the first one is gone', async() => {
    let finish: (response: Response) => void = () => {};
    fetchStub.mockImplementation((url, init) => new Promise((resolve, reject) => {
      finish = resolve;
      answerNever(url, init).catch(reject);
    }));
    const first = mount();
    const second = mount();
    await wait(10);

    first.unmount();
    finish(new Response('{"type":"image"}'));
    await wait(10);

    expect(second.result.current.data).toEqual(IMAGE);
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });
});
