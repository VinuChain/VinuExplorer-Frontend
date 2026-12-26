// @vitest-environment jsdom

import type { QueryClient } from '@tanstack/react-query';
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

import type { TokenInstance } from 'types/api/token';

import useQueryClientConfig from 'lib/api/useQueryClientConfig';
import { MetadataUpdateContext } from 'ui/tokenInstance/contexts/metadataUpdate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from 'vitest/lib';

import NftMedia from './NftMedia';

vi.mock('@chakra-ui/react', () => ({
  [String('AspectRatio')]: ({ children, ref }: { children: React.ReactNode; ref: React.Ref<HTMLDivElement> }) => <div ref={ ref }>{ children }</div>,
  [String('Box')]: ({ children }: { children: React.ReactNode }) => <div>{ children }</div>,
  chakra: { video: ({ ref }: { ref: React.Ref<HTMLVideoElement> }) => <video ref={ ref } data-testid="video"/> },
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
    // the settings of the app, its retries included
    queryClient = renderHook(() => useQueryClientConfig()).result.current;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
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

  function getCheckedUrls() {
    return fetchStub.mock.calls.map(([ url ]) => new URL(url, 'http://localhost').searchParams.get('url'));
  }

  const firstAnswers = [ [ 'was busy', BUSY ], [ 'gave no type', NO_TYPE ] ] as const;

  describe.each(firstAnswers)('on the next visit after the server %s', (_name, firstAnswer) => {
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
      fetchStub.mockClear();
      answerWith(getAnswer);
      await openNft(data);
      // the old answer does not count while the server is asked again
      expectOnly('loading');
    }

    it.each([
      { name: 'the image', data: { ...NFT, image_url: IMAGE }, shown: IMAGE },
      { name: 'the animation', data: { ...NFT, animation_url: ANIMATION }, shown: ANIMATION },
      { name: 'the animation of an NFT with both', data: { ...NFT, animation_url: ANIMATION, image_url: IMAGE }, shown: ANIMATION },
    ])('shows $name, and checks nothing else', async({ data, shown }) => {
      await openAgain(data, () => WITH_TYPE);
      await wait(2_500);

      expect(screen.queryByTestId('image')?.textContent).toBe(shown);
      expect(screen.queryByTestId('placeholder')).toBeNull();
      expect(getCheckedUrls()).toEqual([ shown ]);
    });

    it('shows the image when the animation still has no type', async() => {
      await openAgain({ ...NFT, animation_url: ANIMATION, image_url: IMAGE }, (url) => url === ANIMATION ? NO_TYPE : WITH_TYPE);
      await wait(2_500);

      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
      expect(screen.queryByTestId('placeholder')).toBeNull();
      expect(getCheckedUrls()).toEqual([ ANIMATION, IMAGE ]);
    });

    it('shows the placeholder again when neither has a type', async() => {
      await openAgain({ ...NFT, animation_url: ANIMATION, image_url: IMAGE }, () => NO_TYPE);
      await wait(3_000);

      expect(screen.queryByTestId('placeholder')).not.toBeNull();
      expect(screen.queryByTestId('loading')).toBeNull();
      expect(getCheckedUrls()).toEqual([ ANIMATION, IMAGE ]);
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

  it('checks the animation first on the next visit when it had no type and the image check was busy', async() => {
    const data = { ...NFT, animation_url: ANIMATION, image_url: IMAGE };
    answerWith((url) => url === ANIMATION ? NO_TYPE : BUSY);
    const close = await openNft(data);
    await wait(30_000);
    expectOnly('placeholder');
    close();

    fetchStub.mockClear();
    answerWith(() => WITH_TYPE);
    await openNft(data);
    expectOnly('loading');
    await wait(2_500);

    expect(screen.queryByTestId('image')?.textContent).toBe(ANIMATION);
    expect(getCheckedUrls()).toEqual([ ANIMATION ]);
  });

  describe('when the image is known and the animation had no type', () => {
    const data = { ...NFT, animation_url: ANIMATION, image_url: IMAGE };

    it.each([
      { name: 'online', isOnline: true },
      { name: 'offline', isOnline: false },
    ])('shows the image at once on the next visit after the animation check was busy, $name', async({ isOnline }) => {
      answerWith((url) => url === ANIMATION ? BUSY : WITH_TYPE);
      const close = await openNft(data);
      await wait(30_000);
      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
      close();

      fetchStub.mockClear();
      onlineManager.setOnline(isOnline);
      await openNft(data);

      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
      expect(fetchStub).not.toHaveBeenCalled();
    });

    it('checks nothing when the visitor scrolls to the NFT before the page has all its data', async() => {
      answerWith((url) => url === ANIMATION ? NO_TYPE : WITH_TYPE);
      const close = await openNft(data);
      await wait(2_500);
      close();

      fetchStub.mockClear();
      await openPage(data, true);
      act(() => scrollIntoView());
      await wait(500);
      await updatePage(data);
      await wait(2_500);

      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
      expect(fetchStub).not.toHaveBeenCalled();
    });

    it('checks nothing for a second card of the same NFT that the visitor scrolls to later', async() => {
      answerWith((url) => url === ANIMATION ? NO_TYPE : WITH_TYPE);
      await openPage(data);
      const scrollToFirst = scrollIntoView;
      await openPage(data);
      const scrollToSecond = scrollIntoView;

      act(() => scrollToFirst());
      await wait(2_500);
      act(() => scrollToSecond());
      await wait(2_500);

      expect(screen.queryAllByTestId('image').map((element) => element.textContent)).toEqual([ IMAGE, IMAGE ]);
      expect(getCheckedUrls()).toEqual([ ANIMATION, IMAGE ]);
    });
  });

  it('ends the image check of a card that is gone, although another card shows the animation of the same NFT', async() => {
    const data = { ...NFT, animation_url: ANIMATION, image_url: IMAGE };
    answerWith((url) => url === ANIMATION ? WITH_TYPE : BUSY);
    await openNft(data);
    await wait(1_000);
    expect(screen.queryByTestId('image')?.textContent).toBe(ANIMATION);

    // the file of the animation does not load in the second card
    loadImage.mockReturnValue(false);
    const close = await openNft(data);
    expect(getCheckedUrls()).toEqual([ ANIMATION, IMAGE ]);
    close();
    await wait(30_000);

    expect(getCheckedUrls()).toEqual([ ANIMATION, IMAGE ]);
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

  describe('when the image has a known type, but its file does not load', () => {
    const data = { ...NFT, animation_url: ANIMATION, image_url: IMAGE };

    async function visitBefore() {
      answerWith((url) => url === ANIMATION ? NO_TYPE : WITH_TYPE);
      loadImage.mockReturnValue(false);
      const close = await openNft(data);
      await wait(3_000);
      return close;
    }

    async function openAgain(getAnswer: Parameters<typeof answerWith>[0], loadedUrls: Array<string>) {
      const close = await visitBefore();
      close();
      fetchStub.mockClear();
      loadImage.mockClear().mockImplementation((src) => loadedUrls.includes(src));
      answerWith(getAnswer);
      await openNft(data);
    }

    it('shows the placeholder on the first visit, and checks nothing twice', async() => {
      await visitBefore();

      expectOnly('placeholder');
      expect(getCheckedUrls()).toEqual([ ANIMATION, IMAGE ]);
    });

    it('checks the animation again on the next visit, and shows it', async() => {
      await openAgain(() => WITH_TYPE, [ ANIMATION ]);
      expectOnly('loading');
      await wait(2_000);

      expect(screen.queryByTestId('image')?.textContent).toBe(ANIMATION);
      expect(screen.queryByTestId('placeholder')).toBeNull();
      expect(screen.queryByTestId('loading')).toBeNull();
      expect(getCheckedUrls()).toEqual([ ANIMATION ]);
    });

    it.each([
      { name: 'still has no type', answer: NO_TYPE, triedUrls: [ IMAGE ] },
      { name: 'does not load either', answer: WITH_TYPE, triedUrls: [ IMAGE, ANIMATION ] },
    ])('shows the placeholder again on the next visit when the animation $name', async({ answer, triedUrls }) => {
      await openAgain(() => answer, []);
      await wait(5_000);

      expectOnly('placeholder');
      expect(getCheckedUrls()).toEqual([ ANIMATION ]);
      expect(loadImage.mock.calls.map(([ src ]) => src)).toEqual(triedUrls);
    });

    it('checks nothing on the next visit when the image loads again', async() => {
      await openAgain(() => WITH_TYPE, [ IMAGE ]);
      await wait(2_000);

      expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
      expect(fetchStub).not.toHaveBeenCalled();
    });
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

  it.each([ 'before', 'after' ])('shows the skeleton during fallback lookup when the poster loads %s video failure', async(order) => {
    const poster = document.createElement('img');
    vi.stubGlobal('Image', function() {
      return poster;
    });
    answerWith((url) => url === ANIMATION ? { status: 200, body: '{"type":"video"}' } : WITH_TYPE);
    const data = { ...NFT, animation_url: ANIMATION, image_url: IMAGE };
    render(<QueryClientProvider client={ queryClient }><NftMedia data={ data } autoplayVideo={ false }/></QueryClientProvider>);
    act(() => scrollIntoView());
    await wait(3_000);

    expect(poster.src).toBe(IMAGE);
    if (order === 'before') {
      fireEvent.load(poster);
      expect(screen.queryByTestId('loading')).toBeNull();
    }
    fireEvent.error(screen.getByTestId('video'));
    expect(screen.queryByTestId('video')).toBeNull();
    if (order === 'after') {
      fireEvent.load(poster);
    }
    expect(getCheckedUrls()).toEqual([ ANIMATION, IMAGE, IMAGE ]);
    expectOnly('loading');

    await wait(1_500);
    expect(screen.queryByTestId('image')?.textContent).toBe(IMAGE);
    expect(screen.queryByTestId('loading')).toBeNull();
  });

  it('does not restart a cached video when it scrolls into view', async() => {
    const startVideo = vi.spyOn(HTMLMediaElement.prototype, 'src', 'set');
    const data = { ...NFT, animation_url: ANIMATION };
    answerWith(() => ({ status: 200, body: '{"type":"video"}' }));
    const close = await openNft(data);
    await wait(2_000);
    close();

    startVideo.mockClear();
    await openPage(data);
    expect(startVideo).toHaveBeenCalledWith(ANIMATION);
    act(() => scrollIntoView());
    await wait(500);

    expect(startVideo).toHaveBeenCalledTimes(1);
    expect(fetchStub).toHaveBeenCalledTimes(1);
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
    const startVideo = vi.spyOn(HTMLMediaElement.prototype, 'src', 'set');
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

    it('checks the animation first when neither it nor the image had a type', async() => {
      const both = { ...data, animation_url: ANIMATION };
      answerWith(() => NO_TYPE);
      const { rerender } = render(getPageAfter(0, both));
      act(() => scrollIntoView());
      await wait(3_000);
      expectOnly('placeholder');

      answerWith(() => WITH_TYPE);
      rerender(getPageAfter(1, both));
      act(() => scrollIntoView());
      await wait(2_000);

      expect(screen.queryByTestId('image')?.textContent).toBe(ANIMATION);
      expect(getCheckedUrls()).toEqual([ ANIMATION, IMAGE, ANIMATION ]);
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
      const startVideo = vi.spyOn(HTMLMediaElement.prototype, 'src', 'set');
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
