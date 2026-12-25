import { describe, it, expect } from 'vitest';

import { safeDisplayName, sanitizeAttributeText } from './displayName';

// Some test fixtures are intentionally non-ASCII (Cyrillic homoglyphs,
// bidi-overrides, zero-width chars). They are constructed at runtime via
// String.fromCharCode so the source file stays ASCII-only and no-cyrillic-
// string / no-irregular-whitespace rules do not fire on test data.
const CYR_A = String.fromCharCode(0x0430); // CYRILLIC SMALL LETTER A
const RLO = String.fromCharCode(0x202E); // RIGHT-TO-LEFT OVERRIDE
const ZWSP = String.fromCharCode(0x200B); // ZERO WIDTH SPACE

describe('safeDisplayName', () => {
  it.each([
    [ 'keeps a plain ASCII name', 'vitalik.vinu', 'vitalik.vinu' ],
    [ 'keeps a single label', 'cluster-name', 'cluster-name' ],
    [ 'keeps sub-clusters', 'parent/child', 'parent/child' ],
    [ 'accepts an empty name', '', '' ],
    [ 'encodes a label with non-ASCII characters', 'm\u00FCnchen.vinu', 'xn--mnchen-3ya.vinu' ],
    [ 'leaves the other labels as they are', 'vitalik.m\u00FCnchen', 'vitalik.xn--mnchen-3ya' ],
    [ 'strips bidi controls', 'vitalik' + RLO + '.vinu', 'vitalik.vinu' ],
    [ 'strips zero-width characters', 'vitalik' + ZWSP + '.vinu', 'vitalik.vinu' ],
  ])('%s', (_, name, expected) => {
    expect(safeDisplayName(name)).toBe(expected);
  });

  it('encodes a label that mixes Latin and Cyrillic letters', () => {
    expect(safeDisplayName('vit' + CYR_A + 'lik.vinu').startsWith('xn--')).toBe(true);
  });

  it('shows a name missing from the API response as blank', () => {
    const missing = undefined as unknown as string;
    expect(safeDisplayName(missing)).toBe('');
    expect(sanitizeAttributeText(missing)).toBe('');
  });

  it('truncates long names with an ellipsis', () => {
    expect(safeDisplayName('a'.repeat(120) + '.vinu')).toBe('a'.repeat(64) + '\u2026');
    expect(safeDisplayName('abcdefghij.vinu', 5)).toBe('abcde\u2026');
  });
});

describe('sanitizeAttributeText', () => {
  it('strips bidi controls and zero-width characters', () => {
    expect(sanitizeAttributeText('foo' + RLO + 'bar' + ZWSP)).toBe('foobar');
  });

  it('truncates at maxLen', () => {
    expect(sanitizeAttributeText('abcdefghij', 5)).toBe('abcde');
  });

  it('returns empty string for empty input', () => {
    expect(sanitizeAttributeText('')).toBe('');
  });

  it('strips ASCII control chars', () => {
    // <NUL>foo<BEL>bar -> foobar
    const dirty = String.fromCharCode(0x0000) + 'foo' + String.fromCharCode(0x0007) + 'bar';
    expect(sanitizeAttributeText(dirty)).toBe('foobar');
  });
});
