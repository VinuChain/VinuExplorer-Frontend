import type { IncomingMessage, Server, ServerResponse } from 'http';
import { createServer } from 'http';
import type { AddressInfo } from 'net';
import type { NextApiRequest, NextApiResponse } from 'next';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import fetchFactory from './fetchProxy';

vi.mock('nextjs/utils/logger', () => ({
  httpLogger: Object.assign(vi.fn(), { logger: { info: vi.fn(), error: vi.fn() } }),
}));

type Stub = {
  server: Server;
  origin: string;
  requests: Array<Pick<IncomingMessage, 'method' | 'url' | 'headers'>>;
  respond: (req: IncomingMessage, res: ServerResponse) => void;
};

const VISITOR_HEADERS = {
  authorization: 'Bearer visitor',
  'x-csrf-token': 'visitor-csrf',
  'api-v2-temp-token': 'visitor-temp-token',
  'recaptcha-v2-response': 'visitor-recaptcha',
};

const respondOk: Stub['respond'] = (_req, res) => {
  res.setHeader('content-type', 'application/json');
  res.end('{"ok":true}');
};

function redirectTo(location: string, status = 302) {
  return (_req: IncomingMessage, res: ServerResponse) => {
    res.writeHead(status, { location });
    res.end();
  };
}

async function startStub(): Promise<Stub> {
  const stub = { requests: [], respond: respondOk } as unknown as Stub;

  stub.server = createServer((req, res) => {
    stub.requests.push({ method: req.method, url: req.url, headers: req.headers });
    stub.respond(req, res);
  });
  await new Promise<void>((resolve) => stub.server.listen(0, '127.0.0.1', resolve));
  stub.origin = `http://127.0.0.1:${ (stub.server.address() as AddressInfo).port }`;

  return stub;
}

function createRequest(overrides: Partial<NextApiRequest> = {}) {
  return { method: 'GET', headers: VISITOR_HEADERS, cookies: { _explorer_key: 'visitor-session' }, ...overrides } as unknown as NextApiRequest;
}

// Lets a test check which servers got a request before it checks the outcome
async function settle(call: Promise<unknown>) {
  const [ result ] = await Promise.allSettled([ call ]);
  return result;
}

function rejectedWith(message: string) {
  return { status: 'rejected', reason: { message: expect.stringContaining(message) } };
}

// the API the request is for, another configured API, and a host that is not in the config
let api: Stub;
let otherApi: Stub;
let otherHost: Stub;

beforeAll(async() => {
  [ api, otherApi, otherHost ] = await Promise.all([ startStub(), startStub(), startStub() ]);
});

beforeEach(() => {
  [ api, otherApi, otherHost ].forEach((stub) => {
    stub.requests = [];
    stub.respond = respondOk;
  });
});

afterAll(async() => {
  await Promise.all([ api, otherApi, otherHost ].map(({ server }) => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  }));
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
    api.respond = (req, res) => req.url === '/api/account/auth/logout' ? redirectTo('/')(req, res) : respondOk(req, res);

    const response = await fetchFactory(createRequest())(`${ api.origin }/api/account/auth/logout`);

    expect(response.status).toBe(200);
    expect(api.requests.map(({ url }) => url)).toEqual([ '/api/account/auth/logout', '/' ]);
  });

  it('gives up on a redirect loop within the same API', async() => {
    api.respond = redirectTo('/loop');

    const result = await settle(fetchFactory(createRequest())(`${ api.origin }/loop`));

    expect(api.requests).toHaveLength(6);
    expect(result).toMatchObject(rejectedWith('maximum redirect'));
  });
});

describe('API routes', () => {
  // the app config reads the environment once, on import
  async function importHandlers() {
    vi.stubEnv('NEXT_PUBLIC_API_PROTOCOL', 'http');
    vi.stubEnv('NEXT_PUBLIC_API_HOST', '127.0.0.1');
    vi.stubEnv('NEXT_PUBLIC_API_PORT', new URL(api.origin).port);
    vi.stubEnv('NEXT_PUBLIC_ADMIN_SERVICE_API_HOST', otherApi.origin);

    const [ proxy, csrf ] = await Promise.all([ import('pages/api/proxy'), import('pages/api/csrf') ]);
    return { proxy, csrf };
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
    expect(handlers.proxy.getAllowedOrigins().has(otherApi.origin)).toBe(true);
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
});
