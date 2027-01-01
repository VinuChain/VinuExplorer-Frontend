import type { IncomingMessage } from 'http';
import { createServer, get } from 'http';
import type { AddressInfo } from 'net';
import type { NextApiRequest, NextApiResponse } from 'next';
import type * as NodeFetch from 'node-fetch';
import nodeFetch, { Response } from 'node-fetch';

import handler from 'pages/api/proxy';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const GENERAL_API = 'https://core.explorer.test';
const NAMES_API = 'https://names.services.test';
const METADATA_API = 'http://metadata.services.test:3005';
const CHAIN_API = 'https://node.second-chain.test';

const config = vi.hoisted(() => ({
  apis: {} as Record<string, unknown>,
  getMultichainConfig: vi.fn<() => unknown>(),
}));

vi.mock('configs/app', () => ({
  'default': {
    get apis() {
      return config.apis;
    },
    features: { opSuperchain: { isEnabled: true } },
  },
}));

vi.mock('configs/multichain/config.nodejs', () => ({ getValue: config.getMultichainConfig }));

vi.mock('nextjs/utils/logger', () => ({
  httpLogger: Object.assign(vi.fn(), { logger: { info: vi.fn(), error: vi.fn() } }),
}));

vi.mock('node-fetch', async(importOriginal) => ({
  ...await importOriginal<typeof NodeFetch>(),
  'default': vi.fn(),
}));

const fetchMock = vi.mocked(nodeFetch);

function createResponse() {
  const res = {
    status: vi.fn(() => res),
    json: vi.fn(() => res),
    send: vi.fn(() => res),
    setHeader: vi.fn(() => res),
    appendHeader: vi.fn(() => res),
  };

  return res;
}

async function callProxy(path: string, endpoint?: string | Array<string>, overrides: Partial<NextApiRequest> = {}) {
  const req = {
    method: 'GET',
    url: '/node-api/proxy' + path,
    headers: endpoint === undefined ? {} : { 'x-endpoint': endpoint },
    cookies: {},
    ...overrides,
  } as unknown as NextApiRequest;
  const res = createResponse();

  await handler(req, res as unknown as NextApiResponse);

  return res;
}

// Sends the header over a local connection, once per value, and returns it the way Node.js reads it
async function receiveEndpointHeader(values: Array<string>): Promise<Pick<IncomingMessage, 'headers' | 'headersDistinct'>> {
  const server = createServer();

  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return await new Promise((resolve, reject) => {
      server.on('request', (req, res) => {
        res.end();
        resolve({ headers: req.headers, headersDistinct: req.headersDistinct });
      });
      get({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, headers: { 'x-endpoint': values }, agent: false })
        .on('response', (res) => res.resume())
        .on('error', reject);
    });
  } finally {
    server.close();
  }
}

// What the proxy did: the URLs it sent requests to, and the answer to the visitor
async function getOutcome(...args: Parameters<typeof callProxy>) {
  fetchMock.mockClear();
  const res = await callProxy(...args);

  return { requests: fetchMock.mock.calls.map(([ url ]) => url), status: res.status.mock.calls, json: res.json.mock.calls };
}

function forwardedTo(url: string) {
  return { requests: [ url ], status: [ [ 200 ] ], json: [] };
}

const REFUSED = { requests: [], status: [ [ 400 ] ], json: [ [ { error: expect.any(String) } ] ] };

beforeEach(() => {
  config.apis = {
    metadata: { endpoint: METADATA_API },
    rewards: undefined,
    bens: { endpoint: NAMES_API },
    general: { endpoint: GENERAL_API },
  };
  config.getMultichainConfig.mockReset();
  config.getMultichainConfig.mockReturnValue({
    chains: [
      { slug: 'second', app_config: { apis: { userOps: undefined, general: { endpoint: CHAIN_API } } } },
    ],
  });
  fetchMock.mockReset();
  fetchMock.mockImplementation(async() => new Response('{"ok":true}'));
});

describe('/api/proxy allowed requests', () => {
  it('uses the general API without the header', async() => {
    expect(await getOutcome('/api/v2/stats?a=1&b=%2F')).toEqual(forwardedTo(`${ GENERAL_API }/api/v2/stats?a=1&b=%2F`));
  });

  it.each([
    [ 'another configured API', NAMES_API, `${ NAMES_API }/api/v1/lines` ],
    [ 'an http: API on its own port', METADATA_API, `${ METADATA_API }/api/v1/lines` ],
    [ 'an API of a chain in the multichain config', CHAIN_API, `${ CHAIN_API }/api/v1/lines` ],
    [ 'an explicit default port', `${ GENERAL_API }:443`, `${ GENERAL_API }/api/v1/lines` ],
    [ 'a host in upper case', 'HTTPS://CORE.EXPLORER.TEST', `${ GENERAL_API }/api/v1/lines` ],
  ])('forwards to %s', async(_name, endpoint, url) => {
    expect(await getOutcome('/api/v1/lines', endpoint)).toEqual(forwardedTo(url));
  });

  it('accepts a configured endpoint with an explicit default port and a path', async() => {
    config.apis = { general: { endpoint: 'http://core.explorer.test:80/base/' } };

    expect(await getOutcome('/api/v2/stats', 'http://core.explorer.test')).toEqual(forwardedTo('http://core.explorer.test/api/v2/stats'));
  });

  it('passes on the request and the answer unchanged', async() => {
    const apiResponse = new Response('{"message":"invalid"}', {
      status: 422,
      headers: [
        [ 'content-type', 'application/json' ],
        [ 'x-request-id', 'request-1' ],
        [ 'x-internal', 'hidden' ],
        [ 'set-cookie', 'a=1' ],
        [ 'set-cookie', 'b=2' ],
      ],
    });
    fetchMock.mockResolvedValue(apiResponse);

    const res = await callProxy('/api/v2/items', METADATA_API, { method: 'POST', body: { a: 1 }, cookies: { session: 'visitor' } });

    expect(fetchMock.mock.calls).toEqual([ [
      `${ METADATA_API }/api/v2/items`,
      expect.objectContaining({ method: 'POST', body: '{"a":1}', headers: expect.objectContaining({ cookie: 'session=visitor' }) }),
    ] ]);
    expect(res.status.mock.calls).toEqual([ [ 422 ] ]);
    expect(res.send.mock.calls).toEqual([ [ apiResponse.body ] ]);
    expect(res.setHeader.mock.calls).toEqual([ [ 'x-request-id', 'request-1' ], [ 'content-type', 'application/json' ] ]);
    expect(res.appendHeader.mock.calls).toEqual([ [ 'set-cookie', 'a=1' ], [ 'set-cookie', 'b=2' ] ]);
  });
});

describe('/api/proxy refused requests', () => {
  it.each([
    [ 'another host', 'https://evil.example.net' ],
    [ 'another scheme', 'http://core.explorer.test' ],
    [ 'another scheme on the same port', 'http://core.explorer.test:443' ],
    [ 'another port', `${ GENERAL_API }:8443` ],
    [ 'a missing port', 'http://metadata.services.test' ],
    [ 'a host with an extra prefix', 'https://evil-core.explorer.test' ],
    [ 'a subdomain of an allowed host', 'https://evil.core.explorer.test' ],
    [ 'a host with an extra suffix', `${ GENERAL_API }.evil.net` ],
    [ 'a host with a trailing dot', `${ GENERAL_API }.` ],
    [ 'an allowed host as the user name', `${ GENERAL_API }@evil.example.net` ],
    [ 'a user name', 'https://user@core.explorer.test' ],
    [ 'a password', 'https://:secret@core.explorer.test' ],
    [ 'an unreadable address', 'not a url' ],
    [ 'a host without a scheme', 'core.explorer.test' ],
    [ 'a file: address', 'file:///etc/passwd' ],
    [ 'an ftp: address', 'ftp://core.explorer.test' ],
    [ 'a data: address', 'data:text/plain,hello' ],
    [ 'a blob: address of an allowed host', `blob:${ GENERAL_API }/id` ],
    [ 'an empty header', '' ],
    [ 'an outside address with a comma', 'https://evil.example.net/v1,public' ],
    [ 'a repeated header, as a list', [ `${ GENERAL_API }/`, METADATA_API ] ],
  ])('refuses %s in the header', async(_name, endpoint) => {
    expect(await getOutcome('/api/v2/stats', endpoint)).toEqual(REFUSED);
  });

  it.each([
    [ 'a protocol-relative path', '//evil.example.net/path' ],
    [ 'two backslashes', '\\\\evil.example.net/path' ],
    [ 'a slash and a backslash', '/\\evil.example.net/path' ],
    [ 'a backslash and a slash', '\\/evil.example.net/path' ],
    [ 'a tab between the slashes', '/\t/evil.example.net/path' ],
    [ 'another port', '//core.explorer.test:8443/path' ],
    [ 'a user name', '//user:secret@core.explorer.test/path' ],
    [ 'an unreadable host', '//[/path' ],
    [ 'a full address', 'https://evil.example.net/path' ],
    [ 'a data: address', 'data:text/plain,hello' ],
    [ 'a blob: address of an allowed host', `blob:${ GENERAL_API }/id` ],
  ])('refuses a path with %s', async(_name, path) => {
    expect(await getOutcome(path)).toEqual(REFUSED);
    expect(await getOutcome(path, GENERAL_API)).toEqual(REFUSED);
  });

  it('refuses a full address as the request URL', async() => {
    expect(await getOutcome('', undefined, { url: 'https://evil.example.net/path' })).toEqual(REFUSED);
  });

  it('refuses a request without the header if there is no general API', async() => {
    config.apis = { general: undefined, metadata: { endpoint: METADATA_API } };

    expect(await getOutcome('/api/v2/stats')).toEqual(REFUSED);
  });

  it('does not match opaque origins with each other', async() => {
    config.apis = { general: { endpoint: 'custom://api' }, metadata: { endpoint: 'null' } };

    expect(await getOutcome('/api/v2/stats')).toEqual(REFUSED);
    expect(await getOutcome('/api/v2/stats', 'custom://api')).toEqual(REFUSED);
    expect(await getOutcome('/api/v2/stats', 'other://evil')).toEqual(REFUSED);
  });

  it('does not take an allowed origin from a configured blob: address', async() => {
    config.apis = { general: { endpoint: 'blob:https://evil.example.net/id' } };

    expect(await getOutcome('/api/v2/stats', 'https://evil.example.net')).toEqual(REFUSED);
  });
});

describe('/api/proxy with a comma in the header', () => {
  const OUTSIDE = 'https://evil.example.net';

  it.each([
    [ 'path', 'https://stats.example.test/v1,public' ],
    [ 'query', 'https://stats.example.test/v1?scope=a,b' ],
  ])('forwards to a configured address with a comma in the %s', async(_name, endpoint) => {
    config.apis = { general: { endpoint: GENERAL_API }, stats: { endpoint } };
    const received = await receiveEndpointHeader([ endpoint ]);

    expect(await getOutcome('/api/v1/lines', undefined, received)).toEqual(forwardedTo('https://stats.example.test/api/v1/lines'));
    expect(await getOutcome('', undefined, received)).toEqual(forwardedTo(endpoint));
    expect(await getOutcome('/api/v1/lines', endpoint)).toEqual(forwardedTo('https://stats.example.test/api/v1/lines'));
  });

  it.each([
    [ 'an allowed and an outside address', [ `${ GENERAL_API }/`, `${ OUTSIDE }/` ] ],
    [ 'an outside and an allowed address', [ `${ OUTSIDE }/`, `${ GENERAL_API }/` ] ],
    [ 'the same allowed address twice', [ `${ GENERAL_API }/`, `${ GENERAL_API }/` ] ],
  ])('refuses a header sent twice, with %s', async(_name, values) => {
    const received = await receiveEndpointHeader(values);

    expect(received.headers['x-endpoint']).toBe(values.join(', '));
    expect(await getOutcome('/api/v2/stats', undefined, received)).toEqual(REFUSED);
  });

  it('refuses joined values that start with an outside address', async() => {
    expect(await getOutcome('/api/v2/stats', `${ OUTSIDE }/, ${ GENERAL_API }/`)).toEqual(REFUSED);
  });

  it('reads joined values that start with an allowed address as that address', async() => {
    expect(await getOutcome('/api/v2/stats', `${ GENERAL_API }/, ${ OUTSIDE }/`)).toEqual(forwardedTo(`${ GENERAL_API }/api/v2/stats`));
  });
});

describe('/api/proxy with a broken config', () => {
  const BROKEN_APIS = {
    empty: null,
    noEndpoint: {},
    emptyEndpoint: { endpoint: '' },
    unreadable: { endpoint: 'not a url' },
    wrongType: { endpoint: [ 'https://evil.example.net' ] },
  };

  const BROKEN_MULTICHAIN_CONFIGS: Array<[ string, unknown ]> = [
    [ 'missing', undefined ],
    [ 'empty', {} ],
    [ 'not a list of chains', { chains: 'https://evil.example.net' } ],
  ];

  it('skips broken entries and keeps the readable ones', async() => {
    config.apis = { ...BROKEN_APIS, general: { endpoint: GENERAL_API } };
    config.getMultichainConfig.mockReturnValue({
      chains: [ null, {}, { app_config: {} }, { app_config: { apis: BROKEN_APIS } }, { app_config: { apis: { general: { endpoint: CHAIN_API } } } } ],
    });

    expect(await getOutcome('/api/v2/stats', CHAIN_API)).toEqual(forwardedTo(`${ CHAIN_API }/api/v2/stats`));
  });

  it('refuses other hosts with broken entries', async() => {
    config.apis = BROKEN_APIS;
    config.getMultichainConfig.mockReturnValue({ chains: [ null, {}, { app_config: { apis: BROKEN_APIS } } ] });

    expect(await getOutcome('/api/v2/stats', 'https://evil.example.net')).toEqual(REFUSED);
  });

  it.each(BROKEN_MULTICHAIN_CONFIGS)('forwards to the app APIs if the multichain config is %s', async(_name, value) => {
    config.getMultichainConfig.mockReturnValue(value);

    expect(await getOutcome('/api/v2/stats')).toEqual(forwardedTo(`${ GENERAL_API }/api/v2/stats`));
  });

  it.each(BROKEN_MULTICHAIN_CONFIGS)('refuses other hosts if the multichain config is %s', async(_name, value) => {
    config.getMultichainConfig.mockReturnValue(value);

    expect(await getOutcome('/api/v2/stats', 'https://evil.example.net')).toEqual(REFUSED);
  });

  it('still works if the multichain config cannot be read', async() => {
    config.getMultichainConfig.mockImplementation(() => {
      throw new Error('unreadable');
    });

    expect(await getOutcome('/api/v2/stats')).toEqual(forwardedTo(`${ GENERAL_API }/api/v2/stats`));
  });

  it('refuses the APIs of chains if the multichain config cannot be read', async() => {
    config.getMultichainConfig.mockImplementation(() => {
      throw new Error('unreadable');
    });

    expect(await getOutcome('/api/v2/stats', CHAIN_API)).toEqual(REFUSED);
  });
});

it('/api/proxy answers with 500 if the request has no URL', async() => {
  const res = await callProxy('', undefined, { url: undefined });

  expect(fetchMock).not.toHaveBeenCalled();
  expect(res.status.mock.calls).toEqual([ [ 500 ] ]);
  expect(res.json.mock.calls).toEqual([ [ { error: 'no url provided' } ] ]);
});
