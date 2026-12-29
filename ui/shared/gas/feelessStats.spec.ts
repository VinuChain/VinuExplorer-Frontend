import { describe, expect, it, vi } from 'vitest';

import { formatFeelessPercentage, formatTotalRefunded } from './feelessStats';

import 'lib/setLocale';

vi.mock('configs/app', () => ({ 'default': { chain: { currency: { decimals: 18 } } } }));
vi.mock('lib/units', () => ({ currencyUnits: {} }));

describe('formatFeelessPercentage', () => {
  it.each([
    [ 0, '1', '<0.01%' ],
    [ 0, '0', '0%' ],
    [ 0, null, '0%' ],
    [ 12.346, '1', '12.35%' ],
  ])('shows %s with a refund total of %s as %s', (percentage, total, expected) => {
    expect(formatFeelessPercentage(percentage, total)).toBe(expected);
  });
});

describe('formatTotalRefunded', () => {
  it('leaves the unit out when the network has no symbol', () => {
    expect(formatTotalRefunded('4000000000000000', undefined)).toBe('0.004');
  });

  it.each([
    [ '4000000000000000', '0.004 VC' ],
    [ '0', '0 VC' ],
    [ '1234567000000000000000', '1,234.57 VC' ],
  ])('formats %s wei as %s', (total, expected) => {
    expect(formatTotalRefunded(total, 'VC')).toBe(expected);
  });
});
