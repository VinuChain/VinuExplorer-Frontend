import dns from 'dns';
import http from 'http';
import https from 'https';
import type { LookupFunction } from 'net';
import { isIP } from 'net';
import type { Response } from 'node-fetch';
import nodeFetch from 'node-fetch';

import isPublicAddress from './publicAddress';

const MAX_REDIRECTS = 5;

export interface Checks {
  isAllowedAddress: (address: string) => boolean;
  isAllowedPort: (port: string) => boolean;
}

const DEFAULT_CHECKS: Checks = {
  isAllowedAddress: isPublicAddress,
  // URL leaves the port empty when it is the default one of the scheme
  isAllowedPort: (port) => port === '',
};

// Sends a HEAD request to a URL that a visitor or a token chose. It only contacts public addresses.
// The signal ends the whole redirect chain.
// Only tests pass their own checks, to reach their local servers.
export default async function headPublicUrl(url: string, signal: AbortSignal, checks: Checks = DEFAULT_CHECKS): Promise<Response> {
  // The socket connects to the addresses this function returns, so a later DNS answer cannot replace the checked one
  const lookup: LookupFunction = (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) {
        callback(error, []);
        return;
      }

      const allowed = addresses.filter(({ address }) => checks.isAllowedAddress(address));

      if (allowed.length === 0) {
        callback(new Error('The host has no allowed address'), []);
      } else if (options.all) {
        callback(null, allowed);
      } else {
        callback(null, allowed[0].address, allowed[0].family);
      }
    });
  };

  return nodeFetch(url, {
    method: 'HEAD',
    follow: MAX_REDIRECTS,
    signal,
    // node-fetch calls this function before it connects, for the first request and again for every redirect
    agent: (target) => {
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
    },
  });
}
