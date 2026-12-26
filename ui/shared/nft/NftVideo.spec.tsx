// @vitest-environment jsdom

import React from 'react';

import type { TokenInstance } from 'types/api/token';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from 'vitest/lib';

import NftVideo from './NftVideo';

vi.mock('@chakra-ui/react', async(importOriginal) => ({
  ...await importOriginal<object>(),
  chakra: { video: ({ ref }: { ref: React.Ref<HTMLVideoElement> }) => <video ref={ ref } data-testid="video"/> },
}));

const NFT: TokenInstance = {
  is_unique: true,
  id: '1',
  holder_address_hash: null,
  // without a file extension, so the page has to ask the server for the type
  image_url: 'https://media.example/ipfs/image',
  animation_url: 'https://media.example/ipfs/animation',
  external_app_url: null,
  metadata: null,
  owner: null,
  thumbnails: null,
};

const fetchStub = vi.fn<(url: string) => Promise<Response>>();

describe('NftVideo', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchStub);
    fetchStub.mockReset().mockImplementation(() => Promise.resolve(new Response('{"type":"image"}')));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const props = { src: NFT.animation_url as string, transport: 'http' as const, instance: NFT };

  it('does not check or set a poster for a video that plays at once', async() => {
    await act(async() => {
      render(<NftVideo { ...props } autoPlay/>);
    });

    expect(fetchStub).not.toHaveBeenCalled();
    expect(screen.getByTestId<HTMLVideoElement>('video').poster).toBe('');
  });

  it('checks the image and sets it as the HTTP poster for a video that waits for the pointer', async() => {
    render(<NftVideo { ...props } autoPlay={ false }/>);

    await waitFor(() => expect(screen.getByTestId<HTMLVideoElement>('video').poster).toBe(NFT.image_url));
    expect(fetchStub.mock.calls.map(([ url ]) => new URL(url, 'http://localhost').searchParams.get('url'))).toEqual([ NFT.image_url ]);
  });

  it('keeps the video playable when the HTTP poster fails to load', async() => {
    const poster = document.createElement('img');
    vi.stubGlobal('Image', function() {
      return poster;
    });
    const onError = vi.fn();
    const onLoad = vi.fn();
    render(<NftVideo { ...props } autoPlay={ false } onError={ onError } onLoad={ onLoad }/>);
    const video = screen.getByTestId<HTMLVideoElement>('video');

    await waitFor(() => expect(poster.src).toBe(NFT.image_url));
    fireEvent.error(poster);
    expect(onError).not.toHaveBeenCalled();
    expect(onLoad).not.toHaveBeenCalled();
    expect(video.src).toBe(NFT.animation_url);
    fireEvent.canPlayThrough(video);
    expect(onLoad).toHaveBeenCalledOnce();
  });
});
