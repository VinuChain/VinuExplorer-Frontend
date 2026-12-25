import type { Agent } from 'http';
import type { RequestInit, Response } from 'node-fetch';
import nodeFetch, { isRedirect } from 'node-fetch';

const MAX_REDIRECTS = 5;

// Follows redirects one at a time. "checkTarget" runs before the server connects, for the first URL and for every redirect.
// It throws when the target is not allowed, and can return the agent for the connection.
// node-fetch does not follow redirects itself here, because not all of its redirect errors reach the caller.
export default async function fetchWithRedirects(
  url: string,
  init: RequestInit,
  checkTarget: (target: URL) => Agent | undefined,
): Promise<Response> {
  let target = new URL(url);
  let { method = 'GET', body } = init;

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const agent = checkTarget(target);
    const response = await nodeFetch(target.toString(), { ...init, method, body, agent, redirect: 'manual' });
    const location = isRedirect(response.status) ? response.headers.get('location') : null;

    if (location === null) {
      return response;
    }

    // an unread body would keep the connection open
    response.body?.resume();
    target = new URL(location, target);

    // The Fetch standard asks for the result with GET after these redirects
    if (response.status === 303 ? method !== 'HEAD' : [ 301, 302 ].includes(response.status) && method === 'POST') {
      method = 'GET';
      body = undefined;
    }
  }

  throw new Error(`The maximum redirect count of ${ MAX_REDIRECTS } was reached`);
}
