import type { RequestInit, Response } from 'node-fetch';

import fetchWithRedirects from './fetchWithRedirects';

// Visitor data (cookies, tokens, IP address) is meant for the requested API only, so a redirect may not leave its origin
export default async function fetchSameOrigin(url: string, init: RequestInit): Promise<Response> {
  const { origin } = new URL(url);

  return fetchWithRedirects(url, init, (target) => {
    if (target.origin !== origin) {
      throw new Error(`The API at ${ origin } answered with a redirect to ${ target.origin }, which is not followed`);
    }

    return undefined;
  });
}
