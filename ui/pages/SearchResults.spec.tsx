// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import SearchResults from './SearchResults';

const { header, row, mockUseSearchQuery } = vi.hoisted(() => ({ header: vi.fn(), row: vi.fn(), mockUseSearchQuery: vi.fn() }));

vi.mock('next/router', () => ({ useRouter: () => ({ query: { q: 'token' }, isReady: true }) }));
vi.mock('ui/snippets/searchBar/useSearchQuery', () => ({ 'default': mockUseSearchQuery }));
vi.mock('ui/marketplace/useMarketplaceApps', () => ({ 'default': () => ({ displayedApps: [], isPlaceholderData: false }) }));
vi.mock('lib/contexts/settings', () => ({ useSettingsContext: () => undefined }));

vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('Box')]: Block, chakra: { span: Block } };
});
vi.mock('toolkit/chakra/table', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return {
    [String('TableBody')]: Block,
    [String('TableHeaderSticky')]: Block,
    [String('TableRoot')]: Block,
    [String('TableRow')]: Block,
    [String('TableColumnHeader')]: Block,
    [String('TableColumnHeaderSortable')]: header,
  };
});
vi.mock('toolkit/chakra/skeleton', () => ({ [String('Skeleton')]: () => null }));
vi.mock('toolkit/components/loaders/ContentLoader', () => ({ [String('ContentLoader')]: () => null }));
vi.mock('ui/shared/layout/components', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return Object.fromEntries([ 'Container', 'TopRow', 'MainArea', 'SideBar', 'MainColumn', 'Content', 'Footer' ].map((name) => [ name, Block ]));
});
vi.mock('ui/searchResults/SearchResultTableItem', () => ({ 'default': row }));
vi.mock('ui/searchResults/SearchResultListItem', () => ({ 'default': () => null }));
vi.mock('ui/searchResults/SearchResultsInput', () => ({ 'default': () => null }));
vi.mock('ui/shared/ActionBar', () => ({ 'default': () => null, [String('ACTION_BAR_HEIGHT_DESKTOP')]: 0 }));
vi.mock('ui/shared/AppError/AppErrorBoundary', () => ({ 'default': ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('ui/shared/DataFetchAlert', () => ({ 'default': () => null }));
vi.mock('ui/shared/Page/PageTitle', () => ({ 'default': () => null }));
vi.mock('ui/shared/pagination/Pagination', () => ({ 'default': () => null }));
vi.mock('ui/shared/search/ExternalSearchItem', () => ({ 'default': () => null }));
vi.mock('ui/snippets/header/HeaderAlert', () => ({ 'default': () => null }));
vi.mock('ui/snippets/header/HeaderDesktop', () => ({ 'default': () => null }));
vi.mock('ui/snippets/header/HeaderMobile', () => ({ 'default': () => null }));
vi.mock('ui/snippets/searchBar/SearchBarSuggest/SearchBarSuggestBlockCountdown', () => ({ 'default': () => null }));

const contract = (address: string, name: string | null) => ({
  type: 'contract', name, address_hash: address, is_smart_contract_verified: true,
});

const renderPage = (items: Array<unknown>) => {
  header.mockReturnValue(null);
  row.mockReturnValue(null);
  mockUseSearchQuery.mockReturnValue({
    query: {
      data: { items, next_page_params: null },
      isError: false,
      isPlaceholderData: false,
      pagination: { page: 1, isVisible: false },
    },
    redirectCheckQuery: { isPending: false },
    zetaChainCCTXQuery: { isFetching: false },
    searchTerm: 'token',
    debouncedSearchTerm: 'token',
  });
  render(<SearchResults/>);
};

const sortBy = (field: string) => {
  row.mockClear();
  act(() => header.mock.calls.findLast(([ props ]) => props.sortField === field)?.[0].onSortToggle(field));
  return row.mock.calls.map(([ props ]) => props.data.address_hash);
};

describe('SearchResults', () => {
  afterEach(cleanup);

  it('offers sorting in every column except the one that mixes prices and dates', () => {
    renderPage([ contract('0xaa', 'Alpha') ]);

    expect([ ...new Set(header.mock.calls.map(([ props ]) => props.sortField)) ]).toEqual([ 'rank', 'result', 'details', 'category' ]);
  });

  it('keeps rows without a name last in both sort directions', () => {
    renderPage([ contract('none', null), contract('last', 'Zeta'), contract('first', 'Alpha') ]);

    expect(sortBy('details')).toEqual([ 'first', 'last', 'none' ]);
    expect(sortBy('details')).toEqual([ 'last', 'first', 'none' ]);
  });

  it('sorts contracts by the hash and the name in the columns that show them', () => {
    renderPage([ contract('0xbb', 'Alpha'), contract('0xcc', null), contract('0xaa', 'Zeta') ]);

    expect(sortBy('result')).toEqual([ '0xaa', '0xbb', '0xcc' ]);
    expect(sortBy('details')).toEqual([ '0xbb', '0xaa', '0xcc' ]);
  });
});
