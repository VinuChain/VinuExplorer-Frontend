import type { RequestInit } from 'node-fetch';

const MAX_REDIRECTS = 5;

// Visitor data (cookies, tokens, IP address) is meant for the requested API only, so a redirect may not leave its origin.
// node-fetch calls the "agent" function before it connects, for the first request and again for every redirect.
export default function sameOriginRedirects(url: string): Pick<RequestInit, 'agent' | 'follow'> {
  const { origin } = new URL(url);

  return {
    follow: MAX_REDIRECTS,
    agent: (target) => {
      if (target.origin !== origin) {
        throw new Error(`The API at ${ origin } answered with a redirect to ${ target.origin }, which is not followed`);
      }

      return undefined;
    },
  };
}
