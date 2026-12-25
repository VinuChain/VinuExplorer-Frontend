// @vitest-environment jsdom

import type { QueryClient } from '@tanstack/react-query';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

import type { TokenInstance } from 'types/api/token';

import useQueryClientConfig from 'lib/api/useQueryClientConfig';
import { MetadataUpdateContext } from 'ui/tokenInstance/contexts/metadataUpdate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen } from 'vitest/lib';

import NftMedia from './NftMedia';

vi.mock('@chakra-ui/react', () => ({
  [String('AspectRatio')]: ({ children, ref }: { children: React.ReactNode; ref: React.Ref<HTMLDivElement> }) => <div ref={ ref }>{ children }</div>,
  [String('Box')]: ({ children }: { children: React.ReactNode }) => <div>{ children }</div>,
}));

vi.mock('toolkit/chakra/skeleton', () => ({ [String('Skeleton')]: () => <div data-testid="loading"/> }));
vi.mock('toolkit/hooks/useDisclosure', () => ({ useDisclosure: () => ({ open: false }) }));
vi.mock('./NftFallback', () => ({ 'default': () => <div data-testid="placeholder"/> }));
vi.mock('./NftHtml', () => ({ 'default': () => null }));
vi.mock('./NftImage', () => {
  // The real one reports that the image has loaded, which ends the loading state, or that it cannot load
  const NftImage = ({ src, onLoad, onError }: { src: string; onLoad: () => void; onError: () => void }) => {
    React.useEffect(() => {
      loadImage(src) ? onLoad() : onError();
    }, [ src, onLoad, onError ]);
    return <div data-testid="image">{ src }</div>;
  };
  return { 'default': NftImage };
});
vi.mock('./NftMediaFullscreenModal', () => ({ 'default': () => null }));
vi.mock('./NftVideo', () => {
  // The real one loads the video again when one of these changes
  const NftVideo = ({ src, onLoad, onError }: { src: string; onLoad: () => void; onError: () => void }) => {
    React.useEffect(() => {
      startVideo(src);
    }, [ src, onLoad, onError ]);
    return <div data-testid="video">{ src }</div>;
  };
  return { 'default': NftVideo };
});

// without a file extension, so the page has to ask the server for the type
const ANIMATION = 'https://media.example/ipfs/animation';
const IMAGE = 'https://media.example/ipfs/image';

const NFT: TokenInstance = {
  is_unique: true,
  id: '1',
  holder_address_hash: null,
  image_url: null,
  animation_url: null,
  external_app_url: null,
  metadata: null,
  owner: null,
  thumbnails: null,
};

const BUSY = { status: 503, body: '{}' };
const NO_TYPE = { status: 200, body: '{}' };
const WITH_TYPE = { status: 200, body: '{"type":"image"}' };

const loadImage = vi.fn<(src: string) => boolean>();
const startVideo = vi.fn<(src: string) => void>();
const fetchStub = vi.fn<(url: string) => Promise<Response>>();

// The server takes a second for each answer
function answerWith(getAnswer: (mediaUrl: string | null) => typeof BUSY) {
  fetchStub.mockImplementation(async(url) => {
    const { status, body } = getAnswer(new URL(url, 'http://localhost').searchParams.get('url'));
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    return new Response(body, { status });
  });
}

let queryClient: QueryClient;
let scrollIntoView: () => void;

// jsdom has no IntersectionObserver. This one reports its element when the test scrolls to it.
class IntersectionObserverStub {
  thresholds = [ 0 ];

  constructor(private callback: (entries: Array<Partial<IntersectionObserverEntry>>) => void) {}

  observe(target: Element) {
    scrollIntoView = () => this.callback([ { target, isIntersecting: true, intersectionRatio: 1 } ]);
  }

  unobserve() {}
  disconnect() {}
}

// React renders at the end of each act(), and the check of the second URL starts only after a render. So this goes in short steps.
async function wait(duration: number) {
  for (let left = duration; left > 0; left -= 250) {
    await act(async() => {
      await vi.advanceTimersByTimeAsync(Math.min(left, 250));
    });
  }
}

let updatePage: (data: TokenInstance) => Promise<void>;

function getPage(data: TokenInstance, isLoading: boolean) {
  return <QueryClientProvider client={ queryClient }><NftMedia data={ data } isLoading={ isLoading }/></QueryClientProvider>;
}

// The NFT is on the page, but the visitor did not scroll to it yet
async function openPage(data: TokenInstance, isLoading = false) {
  const { unmount, rerender } = render(getPage(data, isLoading));
  updatePage = async(data) => {
    rerender(getPage(data, false));
    await wait(10);
  };
  await wait(10);

  return unmount;
}

async function openNft(data: TokenInstance) {
  const close = await openPage(data);
  act(() => scrollIntoView());
  await wait(500);

  return close;
}

describe('NftMedia', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
    vi.stubGlobal('fetch', fetchStub);
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
    fetchStub.mockReset();
    loadImage.mockReset().mockReturnValue(true);
    startVideo.mockReset();
    // the settings of the app, its retries included
    queryClient = renderHook(() => useQueryClientConfig()).result.current;
  });

  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    queryClient.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function expectOnly(testId: 'loading' | 'placeholder') {
    expect(screen.queryByTestId('loading') !== null).toBe(testId === 'loading');
    expect(screen.queryByTestId('placeholder') !== null).toBe(testId === 'placeholder');
    expect(screen.queryByTestId('image')).toBeNull();
  }

  // After "no type" for the animation, the image comes first
  const firstAnswers = [ [ 'was busy', BUSY, ANIMATION ], [ 'gave no type', NO_TYPE, IMAGE ] ] as const;

  describe.each(firstAnswers)('on the next visit after the server %s', (_name, firstAnswer, shownOfBoth) => {
    async function visitBefore(data: TokenInstance) {
      answerWith(() => firstAnswer);
      const close = await openNft(data);
      expectOnly('loading');
      await wait(30_000);
      expectOnly('placeholder');
      close();
    }

    async function openAgain(data: TokenInstance, getAnswer: Parameters<typeof answerWith>[0]) {
      await visitBefore(data);
      answerWith(getAnswer);
      await openNft(data);
      // the old answer does not count while the server is asked again
      expectOnly('loading');
    }

    it.each([
      { name: 'the image', data: { ...NFT, image_url: IMAGE }, shown: IMAGE },
      { name: 'the animation', data: { ...NFT, animation_url: ANIMATION }, shown: ANIMATION },
      { name: 'the media of an NFT with both', data: { ...NFT, animation_url: ANIMATION, image_url: IMAGE }, shown: shownOfBoth },
    ])('shows $name', async({ data, shown }) => {
      await openAgain(data, () => WITH_TYPE);
      await wait(1_500);

      expect(screen.queryByTestId('image')?.textContent).toBe(shown);
      expect(screen.queryByTestId('placeholder')).toBeNull();
    });

    it('shows the image when the animation still has no type', async() => {
      await openAgain({ ...NFT, animation_url: ANIMATION, image_url: IMAGE }, (url) => url === ANIMATION ? NO_TYPE : WITH_TYPE);
      await wait(2_500);

      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
      expect(screen.queryByTestId('placeholder')).toBeNull();
    });

    it('shows the placeholder again when neither has a type', async() => {
      await openAgain({ ...NFT, animation_url: ANIMATION, image_url: IMAGE }, () => NO_TYPE);
      await wait(3_000);

      expect(screen.queryByTestId('placeholder')).not.toBeNull();
      expect(screen.queryByTestId('loading')).toBeNull();
    });

    it('does not show the placeholder before the visitor scrolls to the NFT', async() => {
      const data = { ...NFT, image_url: IMAGE };
      await visitBefore(data);
      await openPage(data);

      expect(screen.queryByTestId('loading')).not.toBeNull();
      expect(screen.queryByTestId('placeholder')).toBeNull();
    });

    it('waits for the connection when the visitor is offline', async() => {
      const data = { ...NFT, image_url: IMAGE };
      await visitBefore(data);
      onlineManager.setOnline(false);
      answerWith(() => WITH_TYPE);
      await openNft(data);
      expectOnly('loading');

      act(() => onlineManager.setOnline(true));
      await wait(2_000);

      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
    });
  });

  it('shows a known image at once on the next visit, without asking for the animation again', async() => {
    const data = { ...NFT, animation_url: ANIMATION, image_url: IMAGE };
    answerWith((url) => url === ANIMATION ? NO_TYPE : WITH_TYPE);
    const close = await openNft(data);
    await wait(2_500);
    expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
    expect(fetchStub).toHaveBeenCalledTimes(2);
    close();

    await openNft(data);

    expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
    expect(fetchStub).toHaveBeenCalledTimes(2);
  });

  it('shows a known image at once on the next visit while the visitor is offline', async() => {
    const data = { ...NFT, image_url: IMAGE };
    answerWith(() => WITH_TYPE);
    const close = await openNft(data);
    await wait(2_000);
    close();

    onlineManager.setOnline(false);
    await openNft(data);

    expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
  });

  it('shows the placeholder for an NFT without media, on every visit', async() => {
    const close = await openNft(NFT);
    expectOnly('placeholder');
    close();
    await openNft(NFT);

    expectOnly('placeholder');
    expect(fetchStub).not.toHaveBeenCalled();
  });

  // Nothing has to be checked again, so all NFTs of a page that share this result show it together
  it('shows the placeholder for an NFT without media before the visitor scrolls to it, once that is known', async() => {
    const close = await openNft(NFT);
    close();
    await openPage(NFT);

    expect(screen.queryByTestId('placeholder')).not.toBeNull();
    expect(screen.queryByTestId('loading')).toBeNull();
  });

  it('stays in the loading state until the page has all its data, also for an NFT known to have no media', async() => {
    const close = await openNft(NFT);
    close();
    await openPage(NFT, true);
    expect(screen.queryByTestId('loading')).not.toBeNull();

    await updatePage(NFT);
    expect(screen.queryByTestId('placeholder')).not.toBeNull();
    expect(screen.queryByTestId('loading')).toBeNull();
  });

  it.each([
    { name: 'image', data: { ...NFT, image_url: IMAGE }, url: IMAGE },
    { name: 'animation', data: { ...NFT, animation_url: ANIMATION }, url: ANIMATION },
  ])('shows the $name that an NFT without media gets later', async({ data, url }) => {
    answerWith(() => WITH_TYPE);
    await openNft(NFT);
    expectOnly('placeholder');

    await updatePage(data);
    act(() => scrollIntoView());
    await wait(2_000);

    expect(screen.queryByTestId('image')?.textContent).toBe(url);
    expect(screen.queryByTestId('placeholder')).toBeNull();
    expect(screen.queryByTestId('loading')).toBeNull();
  });

  it('starts again for another NFT with the same URLs', async() => {
    const data = { ...NFT, image_url: IMAGE };
    answerWith(() => NO_TYPE);
    await openNft(data);
    await wait(2_000);
    expectOnly('placeholder');

    answerWith(() => WITH_TYPE);
    await updatePage({ ...data, id: '2' });
    act(() => scrollIntoView());
    await wait(2_000);

    expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
    expect(screen.queryByTestId('placeholder')).toBeNull();
  });

  it.each([
    { type: 'image', data: { ...NFT, image_url: IMAGE } },
    { type: 'video', data: { ...NFT, animation_url: ANIMATION } },
  ])('keeps the same $type element when only other fields change', async({ type, data }) => {
    answerWith(() => ({ status: 200, body: JSON.stringify({ type }) }));
    await openNft(data);
    await wait(2_000);
    const element = screen.getByTestId(type);

    await updatePage({ ...data, metadata: { name: 'New name' }, external_app_url: 'https://app.example' });
    await wait(2_000);

    expect(screen.queryByTestId(type)).toBe(element);
    expect(startVideo).toHaveBeenCalledTimes(type === 'video' ? 1 : 0);
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  describe('when a metadata refresh has ended without an error', () => {
    const data = { ...NFT, image_url: IMAGE };

    function getPageAfter(refreshCount: number, data: TokenInstance) {
      const context = { status: 'INITIAL' as const, setStatus: () => {}, refreshCount, countRefresh: () => {} };
      return <MetadataUpdateContext.Provider value={ context }>{ getPage(data, false) }</MetadataUpdateContext.Provider>;
    }

    async function openAndRefresh(data: TokenInstance, shown: string, getAnswer: Parameters<typeof answerWith>[0]) {
      const { rerender } = render(getPageAfter(0, data));
      act(() => scrollIntoView());
      await wait(2_000);
      const element = screen.getByTestId(shown);

      answerWith(getAnswer);
      rerender(getPageAfter(1, data));
      act(() => scrollIntoView());
      await wait(500);

      return element;
    }

    it('checks an NFT with the placeholder again, and shows its media', async() => {
      answerWith(() => NO_TYPE);
      await openAndRefresh(data, 'placeholder', () => WITH_TYPE);
      await wait(2_000);

      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
      expect(screen.queryByTestId('placeholder')).toBeNull();
      expect(screen.queryByTestId('loading')).toBeNull();
      expect(fetchStub).toHaveBeenCalledTimes(2);
    });

    it('loads an image of a known type again when it could not load before', async() => {
      answerWith(() => WITH_TYPE);
      loadImage.mockReturnValueOnce(false);
      await openAndRefresh(data, 'placeholder', () => WITH_TYPE);

      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
      expect(screen.queryByTestId('placeholder')).toBeNull();
      expect(loadImage).toHaveBeenCalledTimes(2);
    });

    it('checks only once, and keeps the placeholder when there is still no type', async() => {
      answerWith(() => NO_TYPE);
      await openAndRefresh(data, 'placeholder', () => NO_TYPE);

      for (let i = 0; i < 5; i++) {
        await wait(5_000);
        act(() => scrollIntoView());
      }

      expectOnly('placeholder');
      expect(fetchStub).toHaveBeenCalledTimes(2);
    });

    it.each([
      { type: 'image', data: { ...NFT, image_url: IMAGE } },
      { type: 'video', data: { ...NFT, animation_url: ANIMATION } },
    ])('leaves the $type on the page as it is', async({ type, data }) => {
      const getAnswer = () => ({ status: 200, body: JSON.stringify({ type }) });
      answerWith(getAnswer);
      const element = await openAndRefresh(data, type, getAnswer);
      await wait(2_000);

      expect(screen.queryByTestId(type)).toBe(element);
      expect(loadImage).toHaveBeenCalledTimes(type === 'image' ? 1 : 0);
      expect(startVideo).toHaveBeenCalledTimes(type === 'video' ? 1 : 0);
      expect(fetchStub).toHaveBeenCalledTimes(1);
    });
  });

  it('checks only the real media after the loading state, and only once', async() => {
    answerWith(() => WITH_TYPE);
    await openPage({ ...NFT, id: '2', image_url: 'https://media.example/ipfs/stub' }, true);
    act(() => scrollIntoView());
    await wait(500);
    expect(fetchStub).not.toHaveBeenCalled();

    await updatePage({ ...NFT, image_url: IMAGE });
    act(() => scrollIntoView());
    await wait(2_000);

    expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });
});
