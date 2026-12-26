// @vitest-environment jsdom

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import React from 'react';

import type { TokenInstance } from 'types/api/token';

import { getResourceKey } from 'lib/api/useApiQuery';
import * as tokenInstanceMock from 'mocks/tokens/tokenInstance';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from 'vitest/lib';

import { MetadataUpdateProvider, useMetadataUpdateContext } from './contexts/metadataUpdate';
import TokenInstanceMetadataFetcher from './TokenInstanceMetadataFetcher';

const { solveCaptcha, toaster } = vi.hoisted(() => ({
  solveCaptcha: vi.fn<() => Promise<string>>(),
  toaster: { loading: vi.fn(), update: vi.fn(), error: vi.fn(), remove: vi.fn() },
}));

vi.mock('@chakra-ui/react', () => ({ [String('Spinner')]: () => null, [String('Center')]: () => null }));
vi.mock('toolkit/chakra/alert', () => ({ [String('Alert')]: () => null }));
vi.mock('toolkit/chakra/dialog', () => {
  const Children = ({ children }: { children: React.ReactNode }) => <div>{ children }</div>;
  const DialogRoot = ({ children, onOpenChange }: { children: React.ReactNode; onOpenChange: (details: { open: boolean }) => void }) => {
    const handleClose = React.useCallback(() => onOpenChange({ open: false }), [ onOpenChange ]);
    return <div><button data-testid="close" onClick={ handleClose }/>{ children }</div>;
  };
  return { DialogRoot, ...Object.fromEntries([ 'DialogContent', 'DialogHeader', 'DialogBody' ].map((name) => [ name, Children ])) };
});
vi.mock('toolkit/chakra/toaster', () => ({ toaster }));
vi.mock('configs/app/services', () => ({ 'default': { reCaptchaV2: { siteKey: 'site-key' } } }));
vi.mock('ui/shared/reCaptcha/ReCaptcha', () => {
  const ReCaptcha = ({ ref }: { ref: React.Ref<{ executeAsync: () => Promise<string> }> }) => {
    React.useImperativeHandle(ref, () => ({ executeAsync: solveCaptcha }), []);
    return null;
  };
  return { 'default': ReCaptcha };
});

const HASH = '0x55d536e4d6c1993d8ef2e2a4ef77f02088419420';
const ID = '42';

const OLD: TokenInstance = {
  ...tokenInstanceMock.unique,
  id: ID,
  image_url: 'https://media.example/old.jpg',
  metadata: { name: 'Old name' },
  thumbnails: { original: 'https://media.example/old-thumbnail.jpg' },
};

const NEW: TokenInstance = {
  ...OLD,
  image_url: 'https://media.example/new.jpg',
  metadata: { name: 'New name' },
  thumbnails: { original: 'https://media.example/new-thumbnail.jpg' },
};

interface Answer {
  status: number;
  body: unknown;
}

const OLD_ANSWER: Answer = { status: 200, body: OLD };
const NEW_ANSWER: Answer = { status: 200, body: NEW };
const ACCEPTED: Answer = { status: 202, body: { message: 'Refetch metadata request accepted' } };
const NO_ANSWER = null;
const CAPTCHA_REQUIRED: Answer = { status: 429, body: { message: 'reCAPTCHA required' } };

const getInstance = vi.fn<(url: string) => Answer | null>();
const requestRefresh = vi.fn<(url: string) => Answer>();

// The server takes 100 ms for each answer
const fetchStub = async(url: string, params?: { signal?: AbortSignal }) => {
  const answer = url.endsWith('/refetch-metadata') ? requestRefresh(url) : getInstance(url);
  if (!answer) {
    return new Promise<Response>((_resolve, reject) => {
      params?.signal?.addEventListener('abort', () => reject(params.signal?.reason));
    });
  }
  await new Promise((resolve) => setTimeout(resolve, 100));
  params?.signal?.throwIfAborted();
  return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'content-type': 'application/json' } });
};

const Controls = () => {
  const { status, setStatus } = useMetadataUpdateContext() || {};
  const handleClick = React.useCallback(() => setStatus?.('MODAL_OPENED'), [ setStatus ]);
  return <button data-testid="refresh" onClick={ handleClick }>{ status }</button>;
};

// What the media of the NFT gets to see
const seenByMedia = vi.fn<(refreshCount: number | undefined, imageUrl: string | null | undefined) => void>();
const Media = ({ imageUrl }: { imageUrl: string | null | undefined }) => {
  const { refreshCount } = useMetadataUpdateContext() || {};
  React.useEffect(() => {
    seenByMedia(refreshCount, imageUrl);
  }, [ refreshCount, imageUrl ]);
  return null;
};

// Like the real page, it reads the NFT outside the provider, so a change of the context alone does not bring in new data
const Page = ({ id }: { id: string }) => {
  const { data } = useQuery<TokenInstance>({ queryKey, enabled: false });
  return (
    <MetadataUpdateProvider>
      <Controls/>
      <Media imageUrl={ data?.image_url }/>
      <TokenInstanceMetadataFetcher hash={ HASH } id={ id }/>
    </MetadataUpdateProvider>
  );
};

let queryClient: QueryClient;
const queryKey = getResourceKey('general:token_instance', { pathParams: { hash: HASH, id: ID } });

function getPage(id: string) {
  return <QueryClientProvider client={ queryClient }><Page id={ id }/></QueryClientProvider>;
}

// React renders at the end of each act(), so long waits go in steps
async function wait(duration: number) {
  for (let left = duration; left > 0; left -= 500) {
    await act(async() => {
      await vi.advanceTimersByTimeAsync(Math.min(left, 500));
    });
  }
}

async function clickRefresh() {
  const page = render(getPage(ID));
  fireEvent.click(screen.getByTestId('refresh'));
  // the request starts 100 ms after the click and takes 100 ms
  await wait(1_000);
  return page;
}

const getStatus = () => screen.getByTestId('refresh').textContent;
const getLastToast = () => toaster.update.mock.lastCall?.[1];

describe('TokenInstanceMetadataFetcher', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
    vi.stubGlobal('fetch', fetchStub);
    vi.clearAllMocks();
    requestRefresh.mockReset().mockReturnValue(ACCEPTED);
    getInstance.mockReset().mockReturnValue(OLD_ANSWER);
    solveCaptcha.mockReset().mockResolvedValue('captcha-token');
    queryClient = new QueryClient();
    queryClient.setQueryData(queryKey, OLD);
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the new data as soon as the API has it, and then stops asking', async() => {
    getInstance.mockReturnValueOnce(OLD_ANSWER).mockReturnValue(NEW_ANSWER);
    await clickRefresh();
    expect(getStatus()).toBe('WAITING_FOR_RESPONSE');
    expect(queryClient.getQueryData(queryKey)).toEqual(OLD);

    await wait(90_000);

    expect(queryClient.getQueryData(queryKey)).toEqual(NEW);
    expect(getInstance).toHaveBeenCalledTimes(2);
    expect(getInstance.mock.lastCall?.[0]).toContain(`/api/v2/tokens/${ HASH }/instances/${ ID }`);
    expect(getLastToast()).toMatchObject({ type: 'success' });
    expect(getStatus()).toBe('SUCCESS');
  });

  it.each([
    { name: 'image', change: { image_url: NEW.image_url } },
    { name: 'animation', change: { animation_url: 'https://media.example/new.mp4' } },
    { name: 'metadata', change: { metadata: NEW.metadata } },
    { name: 'thumbnails', change: { thumbnails: NEW.thumbnails } },
    { name: 'removed thumbnails', change: { thumbnails: null } },
  ])('takes over the answer when only this changed: $name', async({ change }) => {
    getInstance.mockReturnValue({ status: 200, body: { ...OLD, ...change } });
    await clickRefresh();
    await wait(5_000);

    expect(queryClient.getQueryData(queryKey)).toEqual({ ...OLD, ...change });
    expect(getStatus()).toBe('SUCCESS');
  });

  it('asks 6 times in about a minute and then says that nothing new has arrived, without calling it a failure', async() => {
    await clickRefresh();
    await wait(55_000);
    expect(getStatus()).toBe('WAITING_FOR_RESPONSE');
    await wait(15_000);

    expect(getInstance).toHaveBeenCalledTimes(6);
    expect(getLastToast()).toMatchObject({ type: 'info', description: expect.stringContaining('Nothing new has arrived yet') });
    expect(toaster.error).not.toHaveBeenCalled();
    expect(getStatus()).toBe('INITIAL');
    expect(queryClient.getQueryData(queryKey)).toEqual(OLD);

    await wait(120_000);
    expect(getInstance).toHaveBeenCalledTimes(6);
  });

  it('tells the media about the refresh once, and only after it has the new data', async() => {
    getInstance.mockReturnValue(NEW_ANSWER);
    await clickRefresh();
    // the first answer comes 2.3 s after the click, and every step has its own render
    await wait(1_200);
    for (let i = 0; i < 200; i++) {
      await wait(1);
    }
    await wait(5_000);

    const afterRefresh = seenByMedia.mock.calls.filter(([ refreshCount ]) => refreshCount !== 0);
    expect(afterRefresh).toEqual([ [ 1, NEW.image_url ] ]);
  });

  it('tells the media about a refresh that brought nothing new', async() => {
    await clickRefresh();
    await wait(70_000);

    expect(seenByMedia.mock.calls).toEqual([ [ 0, OLD.image_url ], [ 1, OLD.image_url ] ]);
  });

  it('asks again after a request that failed', async() => {
    getInstance.mockReturnValueOnce({ status: 500, body: {} }).mockReturnValue(NEW_ANSWER);
    await clickRefresh();
    await wait(10_000);

    expect(queryClient.getQueryData(queryKey)).toEqual(NEW);
    expect(getInstance).toHaveBeenCalledTimes(2);
  });

  it('gives up on a request without an answer, and asks again', async() => {
    getInstance.mockReturnValueOnce(NO_ANSWER).mockReturnValue(NEW_ANSWER);
    await clickRefresh();
    await wait(20_000);

    expect(queryClient.getQueryData(queryKey)).toEqual(NEW);
    expect(getInstance).toHaveBeenCalledTimes(2);
    expect(getStatus()).toBe('SUCCESS');
  });

  it('ends after two minutes at most when the server never answers', async() => {
    getInstance.mockReturnValue(NO_ANSWER);
    await clickRefresh();
    await wait(125_000);

    expect(getInstance).toHaveBeenCalledTimes(6);
    expect(getLastToast()).toMatchObject({ type: 'info' });
    expect(getStatus()).toBe('INITIAL');
  });

  it('keeps the new data when an older answer arrives later', async() => {
    let sendOlderAnswer = () => {};
    const olderAnswer = new Promise<TokenInstance>((resolve) => {
      sendOlderAnswer = () => resolve(OLD);
    });
    getInstance.mockReturnValue(NEW_ANSWER);
    await clickRefresh();
    queryClient.fetchQuery({ queryKey, queryFn: () => olderAnswer }).catch(() => {});
    await wait(5_000);
    expect(queryClient.getQueryData(queryKey)).toEqual(NEW);

    sendOlderAnswer();
    await wait(1_000);

    expect(queryClient.getQueryData(queryKey)).toEqual(NEW);
  });

  it('stops the first refresh when a second one starts', async() => {
    await clickRefresh();
    fireEvent.click(screen.getByTestId('refresh'));
    await wait(90_000);

    expect(requestRefresh).toHaveBeenCalledTimes(2);
    expect(getInstance).toHaveBeenCalledTimes(6);
    expect(toaster.update).toHaveBeenCalledTimes(1);
  });

  it('stops without an error when the visitor closes the dialog', async() => {
    requestRefresh.mockReturnValue(CAPTCHA_REQUIRED);
    render(getPage(ID));
    fireEvent.click(screen.getByTestId('refresh'));
    await wait(150);
    expect(requestRefresh).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('close'));
    await wait(10_000);

    expect(toaster.error).not.toHaveBeenCalled();
    expect(requestRefresh).toHaveBeenCalledTimes(1);
    expect(getInstance).not.toHaveBeenCalled();
    expect(getStatus()).toBe('INITIAL');
  });

  describe('when the request is refused', () => {
    it.each([
      { status: 403, message: 'Invalid reCAPTCHA response' },
      { status: 404, message: 'Not found' },
    ])('shows the message of a $status answer', async({ status, message }) => {
      requestRefresh.mockReturnValue({ status, body: { message } });
      await clickRefresh();
      await wait(10_000);

      expect(toaster.error).toHaveBeenCalledTimes(1);
      expect(toaster.error.mock.lastCall?.[0]).toMatchObject({ description: message });
      expect(getStatus()).toBe('ERROR');
      expect(getInstance).not.toHaveBeenCalled();
      expect(seenByMedia.mock.calls).toEqual([ [ 0, OLD.image_url ] ]);
    });

    it('sends the solved captcha', async() => {
      requestRefresh.mockReturnValueOnce(CAPTCHA_REQUIRED);
      await clickRefresh();

      expect(requestRefresh).toHaveBeenCalledTimes(2);
      expect(solveCaptcha).toHaveBeenCalledTimes(1);
      expect(getStatus()).toBe('WAITING_FOR_RESPONSE');
    });

    it('shows the rate limit after a solved captcha, and does not ask for another captcha', async() => {
      requestRefresh.mockReturnValueOnce(CAPTCHA_REQUIRED).mockReturnValue({ status: 429, body: { message: '429 Too Many Requests' } });
      await clickRefresh();
      await wait(5_000);

      expect(solveCaptcha).toHaveBeenCalledTimes(1);
      expect(toaster.error.mock.lastCall?.[0]).toMatchObject({ description: '429 Too Many Requests' });
      expect(getStatus()).toBe('ERROR');
    });
  });

  describe('when the visitor leaves', () => {
    it('stops asking', async() => {
      const { unmount } = await clickRefresh();
      await wait(3_000);
      expect(getInstance).toHaveBeenCalledTimes(1);
      expect(toaster.remove).not.toHaveBeenCalled();
      unmount();
      expect(toaster.remove).toHaveBeenCalledWith(toaster.loading.mock.lastCall?.[0].id);
      await wait(90_000);

      expect(getInstance).toHaveBeenCalledTimes(1);
      expect(toaster.update).not.toHaveBeenCalled();
    });

    it('does not start asking when the request is accepted later', async() => {
      const { unmount } = render(getPage(ID));
      fireEvent.click(screen.getByTestId('refresh'));
      await wait(150);
      expect(requestRefresh).toHaveBeenCalledTimes(1);
      unmount();
      await wait(90_000);

      expect(toaster.loading).not.toHaveBeenCalled();
      expect(toaster.error).not.toHaveBeenCalled();
      expect(getInstance).not.toHaveBeenCalled();
    });

    it('stops asking when another NFT opens in the same page', async() => {
      const { rerender } = await clickRefresh();
      rerender(getPage('43'));
      await wait(90_000);

      expect(getInstance).not.toHaveBeenCalled();
      expect(toaster.update).not.toHaveBeenCalled();
      expect(getStatus()).toBe('INITIAL');
      expect(seenByMedia.mock.calls).toEqual([ [ 0, OLD.image_url ] ]);
    });
  });
});
