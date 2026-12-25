import { EventEmitter } from 'events';
import type { ServerResponse } from 'http';
import type { NextApiRequest, NextApiResponse } from 'next';

import type { Checks } from 'nextjs/utils/headPublicUrl';
import type headPublicUrl from 'nextjs/utils/headPublicUrl';
import { httpLogger } from 'nextjs/utils/logger';

import handler from 'pages/api/media-type';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StubServer } from 'vitest/utils/stubServer';
import { redirectTo, startStubServer } from 'vitest/utils/stubServer';

// undefined means the checks used in production
const testChecks = vi.hoisted(() => ({ current: undefined as Checks | undefined }));
const routeArguments = vi.hoisted(() => vi.fn());
const endTimer = vi.hoisted(() => vi.fn());

vi.mock('nextjs/utils/headPublicUrl', async(importOriginal) => {
  const original = await importOriginal<{ 'default': typeof headPublicUrl }>();
  return {
    ...original,
    'default': (...args: Parameters<typeof headPublicUrl>) => {
      routeArguments(...args);
      return original['default'](args[0], args[1], testChecks.current);
    },
  };
});

vi.mock('nextjs/utils/logger', () => ({
  httpLogger: { logger: { debug: vi.fn(), info: vi.fn(), error: vi.fn() } },
}));

vi.mock('lib/monitoring/metrics', () => ({
  'default': { apiRequestDuration: { startTimer: () => endTimer } },
}));

const ALLOW_LOCAL: Checks = {
  isAllowedAddress: (address) => address === '127.0.0.1',
  isAllowedPort: () => true,
};

const WITH_TYPE = { status: 200, body: { type: 'image' } };
const WITHOUT_TYPE = { status: 200, body: { type: undefined } };

class MockResponse extends EventEmitter {
  answer: { status?: number; body?: unknown } = {};

  status(status: number) {
    this.answer.status = status;
    return this;
  }

  json(body: unknown) {
    this.answer.body = body;
    return this;
  }
}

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

function startCheck(url: string, headers: Record<string, string> = {}) {
  const res = new MockResponse();
  const answer = handler({ query: { url }, headers } as unknown as NextApiRequest, res as unknown as NextApiResponse).then(() => res.answer);

  return { res, answer };
}

type Check = ReturnType<typeof startCheck>;

function getAnswer(...args: Parameters<typeof startCheck>) {
  return startCheck(...args).answer;
}

async function waitForRequests(count: number) {
  const start = Date.now();
  while (media.requests.length < count && Date.now() - start < 2_000) {
    await new Promise((resolve) => setImmediate(resolve));
  }

  expect(media.requests).toHaveLength(count);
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

    expect(await getAnswer(`${ media.origin }/ipfs/cid`)).toEqual(WITH_TYPE);
  });

  it('uses the default checks', async() => {
    const url = `${ media.origin }/`;
    const answer = await getAnswer(url);

    expect(routeArguments.mock.calls).toEqual([ [ url, expect.any(AbortSignal) ] ]);
    expect(media.requests).toHaveLength(0);
    expect(answer).toEqual(WITHOUT_TYPE);
  });

  it('marks its requests, and does not check a URL for a marked request', async() => {
    testChecks.current = ALLOW_LOCAL;
    media.respond = (req, res) => {
      res.setHeader('content-type', 'image/png');
      return req.url === '/first' ? redirectTo('/second')(req, res) : res.end();
    };

    await getAnswer(`${ media.origin }/first`);
    const marker = { 'x-media-type-check': '1' };
    expect(media.requests).toMatchObject([ { url: '/first', headers: marker }, { url: '/second', headers: marker } ]);

    media.requests = [];
    expect(await getAnswer(`${ media.origin }/first`, marker)).toEqual(WITHOUT_TYPE);
    expect(media.requests).toHaveLength(0);
  });

  it('counts every check once, failed ones included', async() => {
    await getAnswer(`${ media.origin }/`);
    testChecks.current = ALLOW_LOCAL;
    await getAnswer(`${ media.origin }/`);
    media.respond = (_req, res) => {
      res.statusCode = 404;
      res.end();
    };
    await getAnswer(`${ media.origin }/`);
    media.respond = (_req, res) => {
      res.statusCode = 503;
      res.end();
    };
    await getAnswer(`${ media.origin }/`);

    expect(endTimer.mock.calls).toEqual([ 500, 200, 404, 'other' ].map((code) => [ { route: '/media-type', code } ]));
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

    expect(refused).toEqual(WITHOUT_TYPE);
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

  describe('while the media hosts have not answered yet', () => {
    const MAX_CHECKS = 100;
    let held: Array<ServerResponse>;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
      testChecks.current = ALLOW_LOCAL;
      held = [];
      media.respond = (_req, res) => {
        res.setHeader('content-type', 'image/png');
        held.push(res);
      };
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    async function startMany(count: number) {
      const checks = Array.from({ length: count }, (_, index) => startCheck(`${ media.origin }/${ index }`));
      await waitForRequests(count);
      return checks;
    }

    async function finishAll(checks: Array<Check>) {
      held.forEach((res) => res.end());
      return Promise.all(checks.map(({ answer }) => answer));
    }

    it('gives up after 10 seconds', async() => {
      const onAnswer = vi.fn();
      const [ check ] = await startMany(1);
      check.answer.then(onAnswer);

      await vi.advanceTimersByTimeAsync(9_999);
      expect(onAnswer).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(await check.answer).toEqual(WITHOUT_TYPE);
      expect(endTimer.mock.calls).toEqual([ [ { route: '/media-type', code: 504 } ] ]);
    });

    it('checks a full inventory page at once', async() => {
      const page = await startMany(50);

      expect(await finishAll(page)).toEqual(Array(50).fill(WITH_TYPE));
    });

    it('sends no request for the checks above the limit, and answers them after 3 seconds', async() => {
      const running = await startMany(MAX_CHECKS);
      const extra = Array.from({ length: 20 }, () => startCheck(`${ media.origin }/extra`));

      await vi.advanceTimersByTimeAsync(3_000);

      expect(await Promise.all(extra.map(({ answer }) => answer))).toEqual(Array(20).fill(WITHOUT_TYPE));
      expect(endTimer.mock.calls).toEqual(Array(20).fill([ { route: '/media-type', code: 503 } ]));
      expect(await finishAll(running)).toEqual(Array(MAX_CHECKS).fill(WITH_TYPE));
      expect(media.requests).toHaveLength(MAX_CHECKS);
    });

    const endings: Array<[ string, (check: Check) => unknown ]> = [
      [ 'gets its answer', () => held[0].end() ],
      [ 'fails', () => held[0].destroy() ],
      [ 'runs out of time', () => vi.advanceTimersByTimeAsync(2_500) ],
      [ 'loses its visitor', (check) => check.res.emit('close') ],
    ];

    it.each(endings)('starts a waiting check when a running one %s', async(_event, endCheck) => {
      const running = await startMany(MAX_CHECKS);
      await vi.advanceTimersByTimeAsync(7_500);
      const waiting = startCheck(`${ media.origin }/waiting`);
      expect(media.requests).toHaveLength(MAX_CHECKS);

      await endCheck(running[0]);
      await waitForRequests(MAX_CHECKS + 1);
      await finishAll(running);

      expect(await waiting.answer).toEqual(WITH_TYPE);
      expect(media.requests[MAX_CHECKS].url).toBe('/waiting');
    });

    it('forgets a waiting check when its visitor leaves', async() => {
      const running = await startMany(MAX_CHECKS);
      const waiting = startCheck(`${ media.origin }/waiting`);

      waiting.res.emit('close');

      expect(await waiting.answer).toEqual(WITHOUT_TYPE);
      expect(endTimer.mock.calls).toEqual([ [ { route: '/media-type', code: 499 } ] ]);
      await finishAll(running);
      expect(media.requests).toHaveLength(MAX_CHECKS);
    });
  });
});
