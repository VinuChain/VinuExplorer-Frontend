import type { TokenInfo } from 'types/api/token';

import { describe, expect, it } from 'vitest';

import { getTokenLabelWebsite } from './tokenLabelUtils';

const token = (website: string | undefined, tagUrl: string) => ({
  socials: { website },
  metadata: { tags: [ { meta: { tagUrl } } ] },
}) as unknown as TokenInfo;

describe('getTokenLabelWebsite', () => {
  it('prefers the website of the token', () => {
    expect(getTokenLabelWebsite(token('https://token.example', 'https://tag.example'))?.domain).toBe('token.example');
  });

  it.each([ undefined, 'token.example', 'mailto:team@token.example' ])('uses the tag URL when the website is %s', (website) => {
    expect(getTokenLabelWebsite(token(website, 'https://tag.example'))?.domain).toBe('tag.example');
  });

  it('returns nothing when neither is a web address', () => {
    expect(getTokenLabelWebsite(token(undefined, 'mailto:team@tag.example'))).toBeUndefined();
  });
});
