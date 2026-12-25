import { pick } from 'es-toolkit';
import type { IncomingMessage } from 'http';
import type { NextApiRequest } from 'next';
import type { NextApiRequestCookies } from 'next/dist/server/api-utils';
import type { RequestInit, Response } from 'node-fetch';
import nodeFetch from 'node-fetch';

import { httpLogger } from 'nextjs/utils/logger';

const MAX_REDIRECTS = 5;

export default function fetchFactory(
  _req: NextApiRequest | (IncomingMessage & { cookies: NextApiRequestCookies }),
) {
  // first arg can be only a string
  // FIXME migrate to RequestInfo later if needed
  return function fetch(url: string, init?: RequestInit): Promise<Response> {
    const cookie = Object.entries(_req.cookies)
      .map(([ key, value ]) => `${ key }=${ value }`)
      .join('; ');

    const headers = {
      accept: _req.headers['accept'] || 'application/json',
      'content-type': _req.headers['content-type'] || 'application/json',
      cookie,
      ...pick(_req.headers, [
        'x-csrf-token',
        'recaptcha-v2-response',
        'user-agent',
        'Authorization', // the old value, just in case
        'authorization', // Node.js automatically lowercases headers
        'show-scam-tokens',
        'api-v2-temp-token',
        // feature flags
        'updated-gas-oracle',
      ]) as Record<string, string | undefined>,
    };

    httpLogger.logger.info({
      message: 'API fetch via Next.js proxy',
      url,
      // headers,
      // init,
    });

    const body = (() => {
      const _body = init?.body;
      if (!_body) {
        return;
      }

      if (typeof _body === 'string') {
        return _body;
      }

      return JSON.stringify(_body);
    })();

    const { origin } = new URL(url);

    return nodeFetch(url, {
      ...init,
      headers,
      body,
      follow: MAX_REDIRECTS,
      // The visitor's cookies and tokens are meant for the requested API only, so a redirect may not leave its origin.
      // node-fetch calls this function before it connects, for the first request and again for every redirect.
      agent: (target) => {
        if (target.origin !== origin) {
          throw new Error(`The API at ${ origin } answered with a redirect to ${ target.origin }, which the proxy does not follow`);
        }

        return undefined;
      },
    });
  };
}
