// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import type BigNumber from 'bignumber.js';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import AddressCoinBalanceListItem from './AddressCoinBalanceListItem';
import AddressCoinBalanceTableItem from './AddressCoinBalanceTableItem';

const { balance, delta } = vi.hoisted(() => ({ balance: vi.fn(), delta: vi.fn() }));

vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('Flex')]: Block, [String('Stat')]: { Root: Block, ValueText: Block, UpIndicator: Block, DownIndicator: Block } };
});
vi.mock('toolkit/chakra/skeleton', () => ({
  [String('Skeleton')]: ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>,
}));
vi.mock('toolkit/chakra/table', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('TableCell')]: Block, [String('TableRow')]: Block };
});
vi.mock('ui/shared/ListItemMobile/ListItemMobile', () => ({ 'default': ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('ui/shared/entities/block/BlockEntity', () => ({ 'default': () => null }));
vi.mock('ui/shared/entities/token/TokenEntity', () => ({ 'default': () => null }));
vi.mock('ui/shared/entities/tx/TxEntity', () => ({ 'default': () => null }));
vi.mock('ui/shared/NativeTokenIcon', () => ({ 'default': () => null }));
vi.mock('ui/shared/time/TimeWithTooltip', () => ({ 'default': () => null }));
vi.mock('ui/shared/value/AssetValue', () => ({ 'default': balance }));
vi.mock('lib/units', () => ({ currencyUnits: { ether: 'COIN' } }));
vi.mock('ui/shared/value/NativeCoinValue', () => ({ 'default': () => null }));
vi.mock('ui/shared/value/SimpleValue', () => ({ 'default': delta }));

const props = {
  block_number: 1, block_timestamp: '2026-01-01T00:00:00Z', transaction_hash: null, value: '3', delta: '2', page: 1, isLoading: false,
};

describe.each([
  [ 'table row', AddressCoinBalanceTableItem ],
  [ 'mobile card', AddressCoinBalanceListItem ],
])('coin balance %s', (_, Item) => {
  afterEach(cleanup);

  it.each([
    [ 'an NFT, which has no decimals', { address_hash: '0x1', symbol: 'NFT', decimals: null }, '2' ],
    [ 'the native coin', null, '2e-18' ],
  ])('scales the change of %s', (_, token, expected) => {
    delta.mockReturnValue(null);
    render(<Item { ...props } token={ token as never }/>);

    expect((delta.mock.lastCall?.[0].value as BigNumber).toString()).toBe(expected);
  });

  it('does not label a token without a symbol with the ticker of the coin', () => {
    balance.mockReturnValue(null);
    delta.mockReturnValue(null);
    const { container } = render(<Item { ...props } token={{ address_hash: '0x1', name: 'Nameless', symbol: null, decimals: '0' } as never}/>);

    expect(balance.mock.lastCall?.[0].asset).toBe('');
    expect(container.textContent).not.toContain('COIN');
  });
});
