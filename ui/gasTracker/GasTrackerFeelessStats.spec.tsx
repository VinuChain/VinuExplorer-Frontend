// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import GasTrackerFeelessStats from './GasTrackerFeelessStats';

vi.mock('configs/app', () => ({ 'default': { chain: { currency: { symbol: 'VC', decimals: 18 } } } }));
vi.mock('lib/units', () => ({ currencyUnits: {} }));
vi.mock('@chakra-ui/react', () => ({ [String('Grid')]: ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('ui/shared/stats/StatsWidget', () => ({ 'default': ({ label, value }: { label: string; value: string }) => <div>{ `${ label }: ${ value }` }</div> }));

const getText = (totalFeeRefunded: string) =>
  render(<GasTrackerFeelessStats totalFeeRefunded={ totalFeeRefunded } feelessTxPercentage={ 0 } isLoading={ false }/>).container.textContent;

describe('GasTrackerFeelessStats', () => {
  afterEach(cleanup);

  it('does not show a small refund total as zero', () => {
    expect(getText('1234000000000000')).toContain('Total refunded: 0.001234 VC');
  });

  it('shows zero when nothing was refunded', () => {
    expect(getText('0')).toContain('Total refunded: 0 VC');
  });

  it('rounds larger totals to two decimals', () => {
    expect(getText('1234567000000000000000')).toContain('Total refunded: 1,234.57 VC');
  });
});
