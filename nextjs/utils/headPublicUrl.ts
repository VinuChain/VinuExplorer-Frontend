import type { LookupAddress } from 'dns';
import dns from 'dns';
import http from 'http';
import https from 'https';
import type { LookupFunction } from 'net';
import { isIP } from 'net';
import type { Response } from 'node-fetch';

import fetchWithRedirects from './fetchWithRedirects';
import isPublicAddress from './publicAddress';

// Every request carries this header, so that the media type route can tell when it is asked about itself
export const CHECK_HEADER = 'x-media-type-check';

export interface Checks {
  isAllowedAddress: (address: string) => boolean;
  isAllowedPort: (port: string) => boolean;
}

const DEFAULT_CHECKS: Checks = {
  isAllowedAddress: isPublicAddress,
  // URL leaves the port empty when it is the default one of the scheme
  isAllowedPort: (port) => port === '',
};

// dns.lookup is not used, because it cannot be cancelled and a slow name server would hold up the other lookups of the process
async function resolveHost(hostname: string, signal: AbortSignal): Promise<Array<LookupAddress>> {
  const resolver = new dns.promises.Resolver({ timeout: 2_000, tries: 2 });
  const cancel = () => resolver.cancel();
  signal.addEventListener('abort', cancel, { once: true });

  try {
    const [ ipv4, ipv6 ] = await Promise.allSettled([ resolver.resolve4(hostname), resolver.resolve6(hostname) ]);

    if (ipv4.status === 'rejected' && ipv6.status === 'rejected') {
      throw ipv4.reason;
    }

    return [
      ...(ipv4.status === 'fulfilled' ? ipv4.value.map((address) => ({ address, family: 4 })) : []),
      ...(ipv6.status === 'fulfilled' ? ipv6.value.map((address) => ({ address, family: 6 })) : []),
    ];
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

// Sends a HEAD request to a URL that a visitor or a token chose. It only contacts public addresses.
// The signal ends the whole redirect chain, name lookups included.
// Only tests pass their own checks, to reach their local servers.
export default async function headPublicUrl(url: string, signal: AbortSignal, checks: Checks = DEFAULT_CHECKS): Promise<Response> {
  const resolveAllowed = async(hostname: string) => {
    const allowed = (await resolveHost(hostname, signal)).filter(({ address }) => checks.isAllowedAddress(address));

    if (allowed.length === 0) {
      throw new Error('The host has no allowed address');
    }

    // When there are several addresses, Node.js gives every one but the last only 250 ms to connect.
    // An IPv6 address that this server cannot reach would then cut off a slow IPv4 one.
    const ipv4 = allowed.filter(({ family }) => family === 4);
    return ipv4.length > 0 ? ipv4 : allowed;
  };

  // The socket connects to the addresses this function returns, so a later DNS answer cannot replace the checked one
  const lookup: LookupFunction = (hostname, options, callback) => {
    resolveAllowed(hostname).then(
      (addresses) => options.all ? callback(null, addresses) : callback(null, addresses[0].address, addresses[0].family),
      (error) => callback(error, []),
    );
  };

  return fetchWithRedirects(url, { method: 'HEAD', headers: { [CHECK_HEADER]: '1' }, signal }, (target) => {
    if (![ 'http:', 'https:' ].includes(target.protocol) || !checks.isAllowedPort(target.port) || target.username || target.password) {
      throw new Error('The URL is not allowed');
    }

    // Node.js does not call "lookup" when the host is an IP address. URL has already turned other spellings
    // of an IPv4 address (decimal, octal, hex, short) into the usual one.
    const host = target.hostname.replace(/^\[|\]$/g, '');
    if (isIP(host) && !checks.isAllowedAddress(host)) {
      throw new Error('The address is not allowed');
    }

    // Node.js refuses a response with more than 16 KiB of headers
    return target.protocol === 'https:' ? new https.Agent({ lookup }) : new http.Agent({ lookup });
  });
}
