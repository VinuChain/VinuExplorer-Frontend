// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import AddressCoinBalanceFilter from './AddressCoinBalanceFilter';

const { select } = vi.hoisted(() => ({ select: vi.fn() }));

vi.mock('@chakra-ui/react', () => ({ createListCollection: (collection: unknown) => collection }));
vi.mock('toolkit/chakra/select', () => ({ [String('Select')]: select }));
vi.mock('ui/shared/entities/token/TokenEntity', () => ({ [String('Icon')]: () => null }));
vi.mock('ui/shared/NativeTokenIcon', () => ({ 'default': () => null }));

const HELD = { address_hash: '0xAbC', symbol: 'HELD' };

const getOptions = (value: string) => {
  select.mockReturnValue(null);
  render(<AddressCoinBalanceFilter value={ value } tokens={ [ HELD as never ] } onChange={ vi.fn() }/>);
  return select.mock.lastCall?.[0].collection.items.map((item: { value: string; label: string }) => [ item.value, item.label ]).slice(2);
};

describe('AddressCoinBalanceFilter', () => {
  afterEach(cleanup);

  it.each([ 'all', 'native', '0xAbC' ])('lists only the held tokens when "%s" is selected', (value) => {
    expect(getOptions(value)).toEqual([ [ '0xAbC', 'HELD' ] ]);
  });

  it('names a token that could not be loaded by its address, so the filter does not look empty', () => {
    expect(getOptions('0xDeF')).toEqual([ [ '0xAbC', 'HELD' ], [ '0xDeF', '0xDeF' ] ]);
  });
});
