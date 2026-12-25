// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import TokenHoldersListItem from './TokenHoldersListItem';
import TokenHoldersTableItem from './TokenHoldersTableItem';

vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return {
    [String('Box')]: Block,
    [String('Grid')]: Block,
    [String('GridItem')]: Block,
    chakra: Object.assign((component: unknown) => component, { span: Block }),
  };
});
vi.mock('toolkit/chakra/skeleton', () => ({
  [String('Skeleton')]: ({ children, loading }: { children?: React.ReactNode; loading?: boolean }) => <div>{ loading ? null : children }</div>,
}));
vi.mock('toolkit/chakra/tooltip', () => ({ [String('Tooltip')]: ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('toolkit/chakra/table', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('TableCell')]: Block, [String('TableRow')]: Block };
});
vi.mock('toolkit/components/truncation/TruncatedText', () => ({ [String('TruncatedText')]: () => null }));
vi.mock('ui/shared/entities/address/AddressEntity', () => ({ 'default': () => null }));
vi.mock('ui/shared/EntityTags/EntityTag', () => ({ 'default': () => null }));
vi.mock('ui/shared/Utilization/Utilization', () => ({ 'default': () => null }));
vi.mock('ui/shared/CopyToClipboard', () => ({ 'default': () => null }));
vi.mock('ui/shared/value/AssetValue', () => ({ 'default': () => null }));

const holder = { address: { hash: '0x1' }, value: '1000000' } as never;
const token = { type: 'ERC-20', decimals: '6', exchange_rate: '0.0012', total_supply: null };

describe.each([
  [ 'table row', TokenHoldersTableItem ],
  [ 'mobile card', TokenHoldersListItem ],
])('token holder %s', (_, Item) => {
  afterEach(cleanup);

  it('shows a holding worth less than a cent', () => {
    render(<Item holder={ holder } token={ token as never } rank={ 1 }/>);
    expect(screen.getByText('$0.0012')).toBeTruthy();
  });

  it('shows no amount while it loads', () => {
    render(<Item holder={ holder } token={ token as never } rank={ 1 } isLoading/>);
    expect(screen.queryByText(/\$/)).toBeNull();
  });

  it('shows a dash when the token has no decimals', () => {
    render(<Item holder={ holder } token={{ ...token, decimals: null } as never} rank={ 1 }/>);
    expect(screen.getByText('-')).toBeTruthy();
  });
});
