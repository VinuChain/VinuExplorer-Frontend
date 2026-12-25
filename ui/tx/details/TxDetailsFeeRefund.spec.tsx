// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import React from 'react';

import type { Transaction } from 'types/api/transaction';

import { expect, it, vi } from 'vitest';

import TxDetailsFeeRefund from './TxDetailsFeeRefund';

vi.mock('ui/shared/DetailedInfo/DetailedInfo', () => ({
  [String('ItemLabel')]: ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>,
  [String('ItemValue')]: ({ children }: { children?: React.ReactNode }) => <div data-testid="value">{ children }</div>,
}));
vi.mock('ui/shared/DetailedInfo/DetailedInfoNativeCoinValue', () => ({ 'default': () => null }));
vi.mock('ui/shared/tx/TxFeeRefundBadge', () => ({ 'default': () => <span>Gas-Free</span> }));

it('puts the feeless badge in a value cell, aligned with the other rows', () => {
  render(<TxDetailsFeeRefund isLoading={ false } data={{ fee: { value: '10' }, fee_refund: '10', exchange_rate: null } as unknown as Transaction}/>);
  expect(screen.getByTestId('value').textContent).toBe('Gas-Free');
});
