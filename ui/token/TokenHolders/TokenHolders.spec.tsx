// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TokenHolders from './TokenHolders';

vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('Box')]: Block, [String('Flex')]: Block };
});
vi.mock('toolkit/chakra/button', () => ({
  [String('Button')]: ({ children, onClick }: { children?: React.ReactNode; onClick?: () => void }) => <button onClick={ onClick }>{ children }</button>,
}));
vi.mock('lib/address/useAddressesMetadata', () => ({ 'default': () => ({ getMetadata: () => undefined }) }));
vi.mock('lib/hooks/useIsMobile', () => ({ 'default': () => false }));
vi.mock('lib/hooks/useIsMounted', () => ({ 'default': () => true }));
vi.mock('ui/address/AddressCsvExportLink', () => ({ 'default': ({ params }: { params: { type: string } }) => <span>export { params.type }</span> }));
vi.mock('ui/shared/ActionBar', () => ({ 'default': () => null }));
vi.mock('ui/shared/DataFetchAlert', () => ({ 'default': () => null }));
vi.mock('ui/shared/DataListDisplay', () => ({ 'default': ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('ui/shared/pagination/Pagination', () => ({ 'default': () => null }));
vi.mock('./TokenHoldersChart', () => ({ 'default': () => <span>chart</span>, [String('DEFAULT_CHART_PERIOD')]: '30d' }));
vi.mock('./TokenHoldersConcentration', () => ({ 'default': () => <span>concentration</span> }));
vi.mock('./TokenHoldersDistribution', () => ({ 'default': () => <span>distribution</span> }));
vi.mock('./TokenHoldersSummaryLine', () => ({ 'default': () => <span>summary</span> }));
vi.mock('./TokenHoldersList', () => ({ 'default': () => <span>list</span> }));
vi.mock('./TokenHoldersTable', () => ({ 'default': () => <span>table</span> }));

const props = {
  token: { address_hash: '0x1', holders_count: '100' },
  holdersQuery: { data: { items: [ { address: { hash: '0x2' }, value: '1' } ] }, isError: false, isPlaceholderData: false, pagination: { page: 1 } },
  pageSize: 10,
} as unknown as React.ComponentProps<typeof TokenHolders>;

describe('TokenHolders', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(cleanup);

  it('offers one export, for the tab on screen', () => {
    render(<TokenHolders { ...props }/>);
    expect(screen.queryAllByText(/^export/).map((node) => node.textContent)).toEqual([ 'export holder-chart' ]);

    fireEvent.click(screen.getByText('Value distribution'));
    expect(screen.queryAllByText(/^export/).map((node) => node.textContent)).toEqual([ 'export distribution' ]);
  });

  it('leaves the figures of the whole collection out of a single instance', () => {
    render(<TokenHolders { ...props } isTokenInstance/>);

    expect(screen.getByText('table')).toBeTruthy();
    [ 'chart', 'concentration', 'summary' ].forEach((text) => expect(screen.queryByText(text)).toBeNull());
    expect(screen.queryAllByText(/^export/)).toHaveLength(0);
  });
});
