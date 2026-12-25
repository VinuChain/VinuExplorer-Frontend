import { describe, it, expect } from 'vitest';

import { encodeVnsName } from './encodeVnsName';

describe('encodeVnsName', () => {
  it('leaves a plain name unchanged', () => {
    expect(encodeVnsName('vitalik.vinu')).toBe('vitalik.vinu');
  });

  it('encodes characters that would break the URL', () => {
    expect(encodeVnsName('foo/bar?baz#qux.vinu')).toBe('foo%2Fbar%3Fbaz%23qux.vinu');
  });

  it('returns an empty string for a name missing from the API response', () => {
    expect(encodeVnsName(undefined as unknown as string)).toBe('');
  });
});
