// @vitest-environment jsdom

import type { QueryClient } from '@tanstack/react-query';
import { QueryClientProvider } from '@tanstack/react-query';
import type { NextApiRequest, NextApiResponse } from 'next';
import type { RequestInit } from 'node-fetch';
import nodeFetch from 'node-fetch';
import React from 'react';

import type { TokenInstance } from 'types/api/token';

import type { Checks } from 'nextjs/utils/headPublicUrl';
import type headPublicUrl from 'nextjs/utils/headPublicUrl';

import useQueryClientConfig from 'lib/api/useQueryClientConfig';
import handler from 'pages/api/media-type';
import useNftMediaInfo from 'ui/shared/nft/useNftMediaInfo';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from 'vitest/lib';
import type { StubServer } from 'vitest/utils/stubServer';
import { startStubServer } from 'vitest/utils/stubServer';

vi.mock('nextjs/utils/headPublicUrl', async(importOriginal) => {
  const original = await importOriginal<{ 'default': typeof headPublicUrl }>();
  const allowLocal: Checks = {
    isAllowedAddress: (address) => address === '127.0.0.1',
    isAllowedPort: () => true,
  };
  return {
    ...original,
    'default': (url: string, signal: AbortSignal) => original['default'](url, signal, allowLocal),
  };
});

vi.mock('nextjs/utils/logger', () => ({
  httpLogger: { logger: { debug: vi.fn(), info: vi.fn(), error: vi.fn() } },
}));

vi.mock('lib/monitoring/metrics', () => ({ 'default': undefined }));

const MAX_CHECKS = 100;

let app: StubServer;
let media: StubServer;
let queryClient: QueryClient;

// Runs the route on a real local server, so that a closed connection reaches it the way it does in the app
function serveRoute(server: StubServer) {
  server.respond = (req, res) => {
    const apiRes = Object.assign(res, {
      status: (status: number) => {
        res.statusCode = status;
        return res;
      },
      json: (body: unknown) => res.end(JSON.stringify(body)),
    });
    const query = Object.fromEntries(new URL(req.url ?? '', server.origin).searchParams);

    handler(Object.assign(req, { query }) as unknown as NextApiRequest, apiRes as unknown as NextApiResponse);
  };
}

beforeAll(async() => {
  [ app, media ] = await Promise.all([ startStubServer(), startStubServer() ]);
});

beforeEach(() => {
  app.reset();
  media.reset();
  serveRoute(app);
  // the page asks its own origin, which is the local server here
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => nodeFetch(app.origin + url, init));
  queryClient = renderHook(() => useQueryClientConfig()).result.current;
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

afterAll(() => Promise.all([ app.close(), media.close() ]));

function createWrapper() {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>;
  };
}

function openNft(id: number) {
  const data: TokenInstance = {
    is_unique: true,
    id: String(id),
    holder_address_hash: null,
    image_url: `${ media.origin }/${ id }`,
    animation_url: null,
    external_app_url: null,
    metadata: null,
    owner: null,
    thumbnails: null,
  };

  return renderHook(() => useNftMediaInfo({ data, size: 'md', field: 'image_url', isEnabled: true }), { wrapper: createWrapper() });
}

describe('media type checks of a page', () => {
  it('stop when the visitor leaves the page, and make room for the next checks', async() => {
    let closedRequests = 0;
    // these media hosts never answer
    media.respond = (_req, res) => {
      res.on('close', () => closedRequests++);
    };
    const page = Array.from({ length: MAX_CHECKS }, (_, index) => openNft(index));
    await vi.waitFor(() => expect(media.requests).toHaveLength(MAX_CHECKS), { timeout: 3_000 });
    expect(closedRequests).toBe(0);

    page.forEach(({ unmount }) => unmount());
    await vi.waitFor(() => expect(closedRequests).toBe(MAX_CHECKS), { timeout: 3_000 });

    media.respond = (_req, res) => {
      res.setHeader('content-type', 'image/png');
      res.end();
    };
    const next = openNft(MAX_CHECKS);

    // a check that had to wait for its turn would take 3 seconds to fail
    await vi.waitFor(() => expect(next.result.current.data).toMatchObject([ { mediaType: 'image' } ]), { timeout: 2_000 });
  });
});
