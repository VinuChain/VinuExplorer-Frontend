import type { NextApiRequest, NextApiResponse } from 'next';

import type { Checks } from 'nextjs/utils/headPublicUrl';
import type headPublicUrl from 'nextjs/utils/headPublicUrl';
import { httpLogger } from 'nextjs/utils/logger';

import handler from 'pages/api/media-type';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StubServer } from 'vitest/utils/stubServer';
import { redirectTo, startStubServer } from 'vitest/utils/stubServer';

// undefined means the checks used in production
const testChecks = vi.hoisted(() => ({ current: undefined as Checks | undefined }));

vi.mock('nextjs/utils/headPublicUrl', async(importOriginal) => {
  const original = await importOriginal<{ 'default': typeof headPublicUrl }>();
  return { 'default': (url: string, signal: AbortSignal) => original['default'](url, signal, testChecks.current) };
});

vi.mock('nextjs/utils/logger', () => ({
  httpLogger: { logger: { debug: vi.fn(), info: vi.fn(), error: vi.fn() } },
}));

const ALLOW_LOCAL: Checks = {
  isAllowedAddress: (address) => address === '127.0.0.1',
  isAllowedPort: () => true,
};

type MockResponse = {
  status: (status: number) => MockResponse;
  json: (body: unknown) => MockResponse;
};

let media: StubServer;

beforeAll(async() => {
  media = await startStubServer();
});

beforeEach(() => {
  media.reset();
  testChecks.current = undefined;
  vi.clearAllMocks();
});

afterAll(() => media.close());

async function getAnswer(url: string | Array<string>) {
  const answer: { status?: number; body?: unknown } = {};
  const res: MockResponse = {
    status: (status) => {
      answer.status = status;
      return res;
    },
    json: (body) => {
      answer.body = body;
      return res;
    },
  };

  await handler({ query: { url } } as unknown as NextApiRequest, res as unknown as NextApiResponse);

  return answer;
}

describe('/api/media-type', () => {
  it.each([
    [ 'image/png', 'image' ],
    [ 'video/mp4', 'video' ],
    [ 'text/html; charset=utf-8', 'html' ],
    [ 'application/json', undefined ],
  ])('answers a URL served as %s with the type %s', async(contentType, type) => {
    testChecks.current = ALLOW_LOCAL;
    media.respond = (_req, res) => {
      res.setHeader('content-type', contentType);
      res.end();
    };

    expect(await getAnswer(`${ media.origin }/ipfs/cid`)).toEqual({ status: 200, body: { type } });
    expect(media.requests).toMatchObject([ { method: 'HEAD', url: '/ipfs/cid' } ]);
  });

  it('follows the redirect of a media gateway', async() => {
    testChecks.current = ALLOW_LOCAL;
    media.respond = (req, res) => {
      res.setHeader('content-type', 'image/png');
      return req.url === '/ipfs/cid' ? redirectTo('/ipfs/cid/')(req, res) : res.end();
    };

    expect(await getAnswer(`${ media.origin }/ipfs/cid`)).toEqual({ status: 200, body: { type: 'image' } });
  });

  it.each([ '127.0.0.1', 'localhost', '2130706433', '[::ffff:127.0.0.1]' ])('sends nothing to a local server written as %s', async(host) => {
    const answer = await getAnswer(`http://${ host }:${ media.port }/`);

    expect(media.requests).toHaveLength(0);
    expect(answer).toEqual({ status: 200, body: { type: undefined } });
  });

  it('gives the same answer for a refused address, a dead one and a missing file', async() => {
    const refused = await getAnswer(`${ media.origin }/`);
    testChecks.current = ALLOW_LOCAL;
    const dead = await getAnswer('http://127.0.0.1:1/');
    media.respond = (_req, res) => {
      res.statusCode = 404;
      res.end();
    };
    const missing = await getAnswer(`${ media.origin }/`);

    expect(refused).toEqual({ status: 200, body: { type: undefined } });
    expect(dead).toEqual(refused);
    expect(missing).toEqual(refused);
  });

  it('keeps failed checks out of the log at its default level', async() => {
    await getAnswer(`${ media.origin }/`);
    testChecks.current = ALLOW_LOCAL;
    media.respond = (_req, res) => {
      res.statusCode = 404;
      res.end();
    };
    await getAnswer(`${ media.origin }/`);

    expect(httpLogger.logger.error).not.toHaveBeenCalled();
    expect(httpLogger.logger.info).not.toHaveBeenCalled();
  });
});
