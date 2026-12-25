import { createSocket } from 'dgram';
import dns from 'dns';
import { once } from 'events';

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

const resolverMethods = dns.promises.Resolver.prototype;

function dnsError(code: string) {
  return Object.assign(new Error(`query ${ code }`), { code });
}

// Each call gets the next IPv4 answer, the last one repeats
function mockDns(...answers: Array<Array<string>>) {
  let call = 0;
  vi.spyOn(resolverMethods, 'resolve6').mockRejectedValue(dnsError('ENODATA'));

  return vi.spyOn(resolverMethods, 'resolve4').mockImplementation((async() => answers[Math.min(call++, answers.length - 1)]) as never);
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

  describe('by default', () => {
    it.each([ 'http://127.0.0.1/', 'http://[::1]/' ])('refuses %s', async(url) => {
      await expect(head(url)).rejects.toThrow('The address is not allowed');
    });

    it.each([ 'http:', 'https:' ])('refuses an %s host with a private IPv4 address', async(protocol) => {
      mockDns([ '10.0.0.1' ]);

      await expect(head(`${ protocol }//media.example/`)).rejects.toThrow('no allowed address');
    });

    it('refuses a host with a private IPv6 address', async() => {
      vi.spyOn(resolverMethods, 'resolve4').mockRejectedValue(dnsError('ENODATA'));
      vi.spyOn(resolverMethods, 'resolve6').mockResolvedValue([ 'fd00::1' ] as never);

      await expect(head('http://media.example/')).rejects.toThrow('no allowed address');
    });
  });

  it.each([
    '127.0.0.1', '127.1', '2130706433', '0177.0.0.1', '0x7f.1', '0x7f000001', '[::ffff:127.0.0.1]', '[::ffff:7f00:1]',
  ])('sends nothing to a local server written as %s', async(host) => {
    const result = await settle(head(`http://${ host }:${ allowed.port }/`, { ...checks, isAllowedAddress: isPublicAddress }));

    expect(allowed.requests).toHaveLength(0);
    expect(result).toMatchObject({ status: 'rejected', reason: { message: 'The address is not allowed' } });
  });

  it.each([ 'http://1.1.1.1:8080/', 'https://1.1.1.1:80/', 'http://1.1.1.1:443/' ])('refuses %s, whose port is not the default one', async(url) => {
    await expect(head(url)).rejects.toThrow('The URL is not allowed');
  });

  it('sends nothing when the URL has a user name or password', async() => {
    const result = await settle(head(`http://user:secret@${ ALLOWED }:${ allowed.port }/`, checks));

    expect(allowed.requests).toHaveLength(0);
    expect(result).toMatchObject({ status: 'rejected', reason: { message: 'The URL is not allowed' } });
  });

  it.each([ 'ftp://1.1.1.1/', 'data:image/png,' ])('refuses the scheme of %s', async(url) => {
    await expect(head(url, checks)).rejects.toThrow('The URL is not allowed');
  });

  it('refuses a value that is not a URL', async() => {
    await expect(head('not a url', checks)).rejects.toThrow('Invalid URL');
  });

  describe('host names', () => {
    it('connects to the address it checked, and does not look the name up again', async() => {
      const resolve4 = mockDns([ ALLOWED ], [ REFUSED ]);

      const response = await head(`http://media.example:${ allowed.port }/`, checks);

      expect(response.status).toBe(200);
      expect(resolve4).toHaveBeenCalledTimes(1);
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

    it('does not look for IPv6 addresses when the host has an IPv4 one', async() => {
      mockDns([ ALLOWED ]);
      const resolve6 = vi.spyOn(resolverMethods, 'resolve6').mockResolvedValue([ '::1' ] as never);

      // nothing listens on this port of either address
      const url = `http://media.example:${ refused.port }/`;
      const result = await settle(head(url, { ...checks, isAllowedAddress: () => true }));

      expect(result).toMatchObject({
        status: 'rejected',
        reason: { message: expect.stringContaining(`connect ECONNREFUSED ${ ALLOWED }:${ refused.port }`) },
      });
      expect(resolve6).not.toHaveBeenCalled();
    });

    it('uses the IPv6 addresses of a host that has no allowed IPv4 one', async() => {
      mockDns([ REFUSED ]);
      vi.spyOn(resolverMethods, 'resolve6').mockResolvedValue([ '::1' ] as never);

      const url = `http://media.example:${ refused.port }/`;
      const result = await settle(head(url, { ...checks, isAllowedAddress: (address) => address === '::1' }));

      expect(refused.requests).toHaveLength(0);
      expect(result).toMatchObject({ status: 'rejected', reason: { message: expect.stringMatching(/connect E\w+ ::1/) } });
    });

    it('tries at most 4 addresses of a host', async() => {
      // nothing listens on this port of the first four
      mockDns([ '127.0.0.11', '127.0.0.12', '127.0.0.13', '127.0.0.14', REFUSED ]);

      const result = await settle(head(`http://media.example:${ refused.port }/`, { ...checks, isAllowedAddress: () => true }));

      expect(refused.requests).toHaveLength(0);
      expect(result).toMatchObject({ status: 'rejected', reason: { code: 'ECONNREFUSED' } });
    });

    it('fails when the host does not exist', async() => {
      vi.spyOn(resolverMethods, 'resolve4').mockRejectedValue(dnsError('ENOTFOUND'));
      vi.spyOn(resolverMethods, 'resolve6').mockRejectedValue(dnsError('ENOTFOUND'));

      await expect(head('http://media.example/', checks)).rejects.toMatchObject({ code: 'ENOTFOUND' });
    });

    it('stops asking a name server that does not answer', async() => {
      const nameServer = createSocket('udp4').bind(0, ALLOWED);
      await once(nameServer, 'listening');

      const resolve4 = resolverMethods.resolve4 as (hostname: string) => Promise<Array<string>>;
      const lookups: Array<ReturnType<typeof settle>> = [];
      mockDns().mockImplementation(function(this: InstanceType<typeof dns.promises.Resolver>, hostname: string) {
        this.setServers([ `${ ALLOWED }:${ nameServer.address().port }` ]);
        const lookup = resolve4.call(this, hostname);
        lookups.push(settle(lookup));
        return lookup;
      } as never);

      const result = await settle(head('http://media.example/', checks, AbortSignal.timeout(300)));

      expect(result).toMatchObject({ status: 'rejected', reason: { name: 'AbortError' } });
      expect(lookups).toHaveLength(1);
      expect(await lookups[0]).toMatchObject({ status: 'rejected', reason: { code: 'ECANCELLED' } });
      expect(resolverMethods.resolve6).not.toHaveBeenCalled();
      nameServer.close();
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
    it.each([ 301, 302, 303, 307, 308 ])('follows a %i redirect to an allowed address with HEAD', async(status) => {
      allowed.respond = (req, res) => req.url === '/ipfs/cid' ? redirectTo('/ipfs/cid/', status)(req, res) : res.end();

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

    it('fails at once on a redirect to a URL with a user name', async() => {
      allowed.respond = redirectTo(`http://user:secret@${ ALLOWED }:${ allowed.port }/next`);

      const result = await settle(head(allowed.origin, checks));

      expect(allowed.requests).toHaveLength(1);
      expect(result).toMatchObject({ status: 'rejected', reason: { message: 'The URL is not allowed' } });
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

    it('stops anywhere in the chain when the signal aborts', async() => {
      allowed.respond = (req, res) => {
        setTimeout(() => redirectTo('/slow')(req, res), 200);
      };

      const result = await settle(head(allowed.origin, checks, AbortSignal.timeout(500)));

      // each hop alone is faster than the signal
      expect(allowed.requests.length).toBeGreaterThan(1);
      expect(allowed.requests.length).toBeLessThan(5);
      expect(result).toMatchObject({ status: 'rejected', reason: { name: 'AbortError' } });
    });
  });

  // Node.js sets this limit. The test fails if the version that runs the tests has no such limit.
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
