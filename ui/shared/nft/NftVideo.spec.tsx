// @vitest-environment jsdom

import React from 'react';

import type { TokenInstance } from 'types/api/token';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from 'vitest/lib';

import NftVideo from './NftVideo';

vi.mock('@chakra-ui/react', async(importOriginal) => ({
  ...await importOriginal<object>(),
  chakra: { video: ({ ref }: { ref: React.Ref<HTMLVideoElement> }) => <video ref={ ref }/> },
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

  it.each([
    { name: 'does not check the image of a video that plays at once', autoPlay: true, checks: 0 },
    { name: 'checks the image of a video that waits for the pointer, to show it as the poster', autoPlay: false, checks: 1 },
  ])('$name', async({ autoPlay, checks }) => {
    await act(async() => {
      render(<NftVideo src={ NFT.animation_url as string } transport="http" instance={ NFT } autoPlay={ autoPlay }/>);
    });

    expect(fetchStub.mock.calls.map(([ url ]) => new URL(url, 'http://localhost').searchParams.get('url'))).toEqual(Array(checks).fill(NFT.image_url));
  });
});
