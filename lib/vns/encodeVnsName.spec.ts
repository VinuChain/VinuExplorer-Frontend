import { describe, it, expect } from 'vitest';

import { encodeVnsName } from './encodeVnsName';

describe('encodeVnsName', () => {
  it('round-trips a plain ASCII name unchanged', () => {
    const encoded = encodeVnsName('vitalik.vinu');
    expect(encoded).toBe('vitalik.vinu');
  });

  it('encodes path separators', () => {
    const encoded = encodeVnsName('foo/bar.vinu');
    expect(encoded).toBe('foo%2Fbar.vinu');
  });

  it('encodes URL meta characters', () => {
    expect(encodeVnsName('foo?bar')).toBe('foo%3Fbar');
    expect(encodeVnsName('foo#bar')).toBe('foo%23bar');
  });

  it('encodes spaces', () => {
    expect(encodeVnsName('foo bar')).toBe('foo%20bar');
  });

  it('encodes non-ASCII safely', () => {
    expect(encodeVnsName('münchen.vinu')).toBe('m%C3%BCnchen.vinu');
  });

  it('returns empty string for empty input', () => {
    expect(encodeVnsName('')).toBe('');
  });

  it('returns an empty string for a name missing from the API response', () => {
    expect(encodeVnsName(undefined as unknown as string)).toBe('');
  });
});
