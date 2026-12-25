import type { LookupAddress } from 'dns';
import dns from 'dns';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StubServer } from 'vitest/utils/stubServer';
import { redirectTo, settle, startStubServer } from 'vitest/utils/stubServer';

import type { Checks } from './headPublicUrl';
import headPublicUrl from './headPublicUrl';
import isPublicAddress from './publicAddress';

const ALLOWED = '127.0.0.1';
const REFUSED = '127.0.0.2';

// The local servers stand for a public address and one that must not be contacted
const checks: Checks = {
  isAllowedAddress: (address) => address === ALLOWED,
  isAllowedPort: () => true,
};

let allowed: StubServer;
let refused: StubServer;

beforeAll(async() => {
  [ allowed, refused ] = await Promise.all([ startStubServer(ALLOWED), startStubServer(REFUSED) ]);
});

beforeEach(() => {
  allowed.reset();
  refused.reset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async() => {
  await Promise.all([ allowed.close(), refused.close() ]);
});

// Each call gets the next answer, the last one repeats
function mockDns(...answers: Array<Array<string>>) {
  let call = 0;
  const lookup = (_hostname: string, _options: unknown, callback: (error: null, addresses: Array<LookupAddress>) => void) => {
    const answer = answers[Math.min(call++, answers.length - 1)];
    process.nextTick(() => callback(null, answer.map((address) => ({ address, family: 4 }))));
  };

  return vi.spyOn(dns, 'lookup').mockImplementation(lookup as never);
}

// Without checks of its own, a call uses the default ones
function head(url: string, ownChecks?: Checks, signal = AbortSignal.timeout(3_000)) {
  return headPublicUrl(url, signal, ownChecks);
}

describe('headPublicUrl()', () => {
  it('sends one HEAD request to an allowed address', async() => {
    const response = await head(`${ allowed.origin }/image`, checks);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(allowed.requests).toMatchObject([ { method: 'HEAD', url: '/image' } ]);
  });

  it.each([
    '127.0.0.1', 'localhost', '127.1', '2130706433', '0177.0.0.1', '0x7f.1', '0x7f000001', '[::ffff:127.0.0.1]', '[::ffff:7f00:1]',
  ])('sends nothing to a local server written as %s', async(host) => {
    const result = await settle(head(`http://${ host }:${ allowed.port }/`, { ...checks, isAllowedAddress: isPublicAddress }));

    expect(allowed.requests).toHaveLength(0);
    expect(result).toMatchObject({ status: 'rejected', reason: { message: expect.stringMatching(/(address is not allowed|no allowed address)/) } });
  });

  it.each([ 'http://1.1.1.1:8080/', 'https://1.1.1.1:80/', 'http://1.1.1.1:443/' ])('refuses %s, whose port is not the default one', async(url) => {
    await expect(head(url)).rejects.toThrow('The URL is not allowed');
  });

  it('sends nothing when the URL has a user name or password', async() => {
    const result = await settle(head(`http://user:secret@${ ALLOWED }:${ allowed.port }/`, checks));

    expect(allowed.requests).toHaveLength(0);
    expect(result.status).toBe('rejected');
  });

  it.each([ 'ftp://1.1.1.1/', 'file:///etc/hosts', 'data:image/png,', 'not a url', '' ])('refuses "%s"', async(url) => {
    await expect(head(url, checks)).rejects.toThrow();
  });

  describe('host names', () => {
    it('connects to the address it checked, and does not look the name up again', async() => {
      const lookup = mockDns([ ALLOWED ], [ REFUSED ]);

      const response = await head(`http://media.example:${ allowed.port }/`, checks);

      expect(response.status).toBe(200);
      expect(lookup).toHaveBeenCalledTimes(1);
      expect(allowed.requests).toHaveLength(1);
    });

    it('sends nothing when no address of the host is allowed', async() => {
      mockDns([ REFUSED, '10.0.0.1' ]);

      const result = await settle(head(`http://media.example:${ refused.port }/`, checks));

      expect(refused.requests).toHaveLength(0);
      expect(result).toMatchObject({ status: 'rejected', reason: { message: expect.stringContaining('no allowed address') } });
    });

    it('skips the addresses of the host that are not allowed', async() => {
      mockDns([ REFUSED, ALLOWED ]);

      const result = await settle(head(`http://media.example:${ refused.port }/`, checks));

      // nothing listens on this port of the allowed address
      expect(refused.requests).toHaveLength(0);
      expect(result).toMatchObject({ status: 'rejected', reason: { code: 'ECONNREFUSED' } });
    });

    it('looks the name up again for a redirect, and checks that answer too', async() => {
      mockDns([ ALLOWED ], [ REFUSED ]);
      allowed.respond = redirectTo(`http://media.example:${ refused.port }/`);

      const result = await settle(head(`http://media.example:${ allowed.port }/`, checks));

      expect(refused.requests).toHaveLength(0);
      expect(allowed.requests).toHaveLength(1);
      expect(result).toMatchObject({ status: 'rejected', reason: { message: expect.stringContaining('no allowed address') } });
    });
  });

  describe('redirects', () => {
    it('follows a redirect to an allowed address', async() => {
      allowed.respond = (req, res) => req.url === '/ipfs/cid' ? redirectTo('/ipfs/cid/')(req, res) : res.end();

      const response = await head(`${ allowed.origin }/ipfs/cid`, checks);

      expect(response.status).toBe(200);
      expect(allowed.requests).toMatchObject([ { method: 'HEAD', url: '/ipfs/cid' }, { method: 'HEAD', url: '/ipfs/cid/' } ]);
    });

    it.each([ 301, 302, 303, 307, 308 ])('sends nothing to a refused address after a %i redirect', async(status) => {
      allowed.respond = redirectTo(refused.origin, status);

      const result = await settle(head(allowed.origin, checks));

      expect(refused.requests).toHaveLength(0);
      expect(allowed.requests).toHaveLength(1);
      expect(result).toMatchObject({ status: 'rejected', reason: { message: 'The address is not allowed' } });
    });

    it('checks the port of a redirect', async() => {
      allowed.respond = redirectTo('/next');
      const isAllowedPort = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);

      const result = await settle(head(allowed.origin, { ...checks, isAllowedPort }));

      expect(allowed.requests).toHaveLength(1);
      expect(result).toMatchObject({ status: 'rejected', reason: { message: 'The URL is not allowed' } });
    });

    it('gives up after 5 redirects', async() => {
      allowed.respond = redirectTo('/loop');

      const result = await settle(head(allowed.origin, checks));

      expect(allowed.requests).toHaveLength(6);
      expect(result).toMatchObject({ status: 'rejected', reason: { message: expect.stringContaining('maximum redirect') } });
    });

    it('has one deadline for the whole chain', async() => {
      allowed.respond = (req, res) => {
        setTimeout(() => redirectTo('/slow')(req, res), 200);
      };

      const result = await settle(head(allowed.origin, checks, AbortSignal.timeout(500)));

      // each hop alone is faster than the deadline
      expect(allowed.requests.length).toBeGreaterThan(1);
      expect(allowed.requests.length).toBeLessThan(5);
      expect(result).toMatchObject({ status: 'rejected', reason: { name: 'AbortError' } });
    });
  });

  it('refuses a response with too many headers', async() => {
    allowed.respond = (_req, res) => {
      res.setHeader('x-padding', 'a'.repeat(20 * 1024));
      res.end();
    };

    const result = await settle(head(allowed.origin, checks));

    expect(allowed.requests).toHaveLength(1);
    expect(result).toMatchObject({ status: 'rejected', reason: { code: 'HPE_HEADER_OVERFLOW' } });
  });
});
