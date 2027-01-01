import type { NextApiRequest, NextApiResponse } from 'next';

import { httpLogger } from 'nextjs/utils/logger';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StubServer } from 'vitest/utils/stubServer';
import { redirectTo, settle, startStubServer } from 'vitest/utils/stubServer';

import fetchFactory from './fetchProxy';

vi.mock('nextjs/utils/logger', () => ({
  httpLogger: Object.assign(vi.fn(), { logger: { info: vi.fn(), error: vi.fn() } }),
}));

const VISITOR_HEADERS = {
  authorization: 'Bearer visitor',
  'x-csrf-token': 'visitor-csrf',
  'api-v2-temp-token': 'visitor-temp-token',
  'recaptcha-v2-response': 'visitor-recaptcha',
};

function createRequest(overrides: Partial<NextApiRequest> = {}) {
  return { method: 'GET', headers: VISITOR_HEADERS, cookies: { _explorer_key: 'visitor-session' }, ...overrides } as unknown as NextApiRequest;
}

function rejectedWith(message: string) {
  return { status: 'rejected', reason: { message: expect.stringContaining(message) } };
}

// the API the request is for, another configured API, and a host that is not in the config
let api: StubServer;
let otherApi: StubServer;
let otherHost: StubServer;

beforeAll(async() => {
  [ api, otherApi, otherHost ] = await Promise.all([ startStubServer(), startStubServer(), startStubServer() ]);
});

beforeEach(() => {
  [ api, otherApi, otherHost ].forEach((stub) => stub.reset());
});

afterAll(async() => {
  await Promise.all([ api, otherApi, otherHost ].map((stub) => stub.close()));
});

describe('fetchProxy', () => {
  it('sends the visitor cookies and headers to the requested API', async() => {
    const response = await fetchFactory(createRequest())(`${ api.origin }/api/v2/stats`);

    expect(await response.json()).toEqual({ ok: true });
    expect(api.requests).toHaveLength(1);
    expect(api.requests[0].headers).toMatchObject({ ...VISITOR_HEADERS, cookie: '_explorer_key=visitor-session' });
  });

  it.each([ 301, 302, 303, 307, 308 ])('does not follow a %i redirect to another host', async(status) => {
    api.respond = redirectTo(`${ otherHost.origin }/landing`, status);

    const result = await settle(fetchFactory(createRequest())(`${ api.origin }/api/v2/stats`));

    expect(otherHost.requests).toHaveLength(0);
    expect(api.requests).toHaveLength(1);
    expect(result).toMatchObject(rejectedWith(otherHost.origin));
  });

  it('does not follow a protocol-relative redirect to another host', async() => {
    api.respond = redirectTo(otherHost.origin.replace('http:', '') + '/landing');

    const result = await settle(fetchFactory(createRequest())(`${ api.origin }/api/v2/stats`));

    expect(otherHost.requests).toHaveLength(0);
    expect(result).toMatchObject(rejectedWith(otherHost.origin));
  });

  it('does not follow a redirect to another scheme on the same host and port', async() => {
    const target = api.origin.replace('http:', 'https:');
    api.respond = redirectTo(`${ target }/landing`);

    const result = await settle(fetchFactory(createRequest())(`${ api.origin }/api/v2/stats`));

    expect(result).toMatchObject(rejectedWith(`redirect to ${ target }`));
  });

  it('fails at once on a redirect to a URL with a user name', async() => {
    api.respond = redirectTo(`${ api.origin.replace('//', '//user:secret@') }/next`);

    const result = await settle(fetchFactory(createRequest())(`${ api.origin }/api/v2/stats`));

    expect(api.requests).toHaveLength(1);
    expect(result).toMatchObject(rejectedWith('credentials'));
  });

  it('does not follow a redirect to a data: URL', async() => {
    api.respond = redirectTo('data:application/json,{}');

    const result = await settle(fetchFactory(createRequest())(`${ api.origin }/api/v2/stats`));

    expect(result).toMatchObject(rejectedWith('redirect'));
  });

  it('checks every hop, not only the first one', async() => {
    api.respond = (req, res) => redirectTo(req.url === '/first' ? '/second' : `${ otherHost.origin }/landing`)(req, res);

    const result = await settle(fetchFactory(createRequest())(`${ api.origin }/first`));

    expect(otherHost.requests).toHaveLength(0);
    expect(api.requests.map(({ url }) => url)).toEqual([ '/first', '/second' ]);
    expect(result).toMatchObject(rejectedWith(otherHost.origin));
  });

  it('follows a redirect within the same API, as sign-out needs', async() => {
    api.respond = (req, res) => req.url === '/api/account/auth/logout' ? redirectTo('/')(req, res) : res.end();

    const response = await fetchFactory(createRequest())(`${ api.origin }/api/account/auth/logout`);

    expect(response.status).toBe(200);
    expect(api.requests.map(({ url }) => url)).toEqual([ '/api/account/auth/logout', '/' ]);
  });

  it('sends the body again on every redirect that keeps the method', async() => {
    api.respond = (req, res) => req.url === '/third' ? req.pipe(res) : redirectTo(req.url === '/first' ? '/second' : '/third', 307)(req, res);

    const response = await fetchFactory(createRequest())(`${ api.origin }/first`, { method: 'POST', body: '{"a":1}' });

    expect(await response.text()).toBe('{"a":1}');
    expect(api.requests.map(({ method, url }) => `${ method } ${ url }`)).toEqual([ 'POST /first', 'POST /second', 'POST /third' ]);
  });

  it.each([ 301, 302, 303 ])('asks for the result of a POST with GET after a %i redirect', async(status) => {
    api.respond = (req, res) => req.url === '/first' ? redirectTo('/result', status)(req, res) : req.pipe(res);

    const response = await fetchFactory(createRequest())(`${ api.origin }/first`, { method: 'POST', body: '{"a":1}' });

    expect(await response.text()).toBe('');
    expect(api.requests.map(({ method, url }) => `${ method } ${ url }`)).toEqual([ 'POST /first', 'GET /result' ]);
  });

  it('does not keep the connection of a redirect open', async() => {
    const onClose = vi.fn();
    api.respond = (req, res) => {
      if (req.url !== '/first') {
        res.end();
        return;
      }

      res.on('close', onClose);
      res.writeHead(302, { location: '/next' });
      // more than the socket buffers hold
      res.end(Buffer.alloc(32 * 1024 * 1024));
    };

    const response = await fetchFactory(createRequest())(`${ api.origin }/first`);

    expect(response.status).toBe(200);
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 3_000 });
  });

  it('gives up on a redirect loop within the same API', async() => {
    api.respond = redirectTo('/loop');

    const result = await settle(fetchFactory(createRequest())(`${ api.origin }/loop`));

    expect(api.requests).toHaveLength(6);
    expect(result).toMatchObject(rejectedWith('maximum redirect'));
  });
});

describe('callers', () => {
  // the app config reads the environment once, on import
  async function importHandlers() {
    vi.stubEnv('NEXT_PUBLIC_API_PROTOCOL', 'http');
    vi.stubEnv('NEXT_PUBLIC_API_HOST', '127.0.0.1');
    vi.stubEnv('NEXT_PUBLIC_API_PORT', new URL(api.origin).port);
    vi.stubEnv('NEXT_PUBLIC_ADMIN_SERVICE_API_HOST', otherApi.origin);

    const [ proxy, csrf, fetchApi ] = await Promise.all([ import('pages/api/proxy'), import('pages/api/csrf'), import('./fetchApi') ]);
    return { proxy, csrf, fetchApi };
  }

  let handlers: Awaited<ReturnType<typeof importHandlers>>;

  beforeAll(async() => {
    handlers = await importHandlers();
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('/api/proxy does not follow a redirect to a host outside the configured APIs', async() => {
    api.respond = redirectTo(`${ otherHost.origin }/landing`);
    const req = createRequest({ url: '/node-api/proxy/api/v2/stats' });

    const result = await settle(handlers.proxy.default(req, {} as NextApiResponse));

    expect(otherHost.requests).toHaveLength(0);
    expect(api.requests).toHaveLength(1);
    expect(result).toMatchObject(rejectedWith(otherHost.origin));
  });

  it('/api/proxy does not carry the visitor headers over to another configured API', async() => {
    // the proxy sends requests to this API when they name it, so it is a configured one
    const directReq = createRequest({ url: '/node-api/proxy/direct', headers: { 'x-endpoint': otherApi.origin } });
    await settle(handlers.proxy.default(directReq, {} as NextApiResponse));
    expect(otherApi.requests).toMatchObject([ { url: '/direct' } ]);
    otherApi.reset();

    api.respond = redirectTo(`${ otherApi.origin }/landing`);
    const req = createRequest({ url: '/node-api/proxy/api/v2/stats' });

    const result = await settle(handlers.proxy.default(req, {} as NextApiResponse));

    expect(otherApi.requests).toHaveLength(0);
    expect(api.requests).toHaveLength(1);
    expect(result).toMatchObject(rejectedWith(otherApi.origin));
  });

  it('/api/csrf does not follow a redirect to another host', async() => {
    api.respond = redirectTo(`${ otherHost.origin }/landing`);

    const result = await settle(handlers.csrf.default(createRequest(), {} as NextApiResponse));

    expect(otherHost.requests).toHaveLength(0);
    expect(api.requests).toHaveLength(1);
    expect(result).toMatchObject(rejectedWith(otherHost.origin));
  });

  it('fetchApi does not follow a redirect to another host', async() => {
    api.respond = redirectTo(`${ otherHost.origin }/landing`);
    const req = { headers: {}, socket: { remoteAddress: '198.51.100.9' } } as unknown as NextApiRequest;

    const data = await handlers.fetchApi.default({ resource: 'general:config_backend_version', req });

    expect(otherHost.requests).toHaveLength(0);
    expect(api.requests).toMatchObject([ { headers: { 'x-forwarded-for': '198.51.100.9' } } ]);
    expect(data).toBeUndefined();
    expect(httpLogger.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: expect.objectContaining({ message: expect.stringContaining(otherHost.origin) }) }),
    );
  });
});
