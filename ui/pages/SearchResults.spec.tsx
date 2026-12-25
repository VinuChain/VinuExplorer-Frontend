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

const token = (address: string, exchangeRate: string | null) => ({
  type: 'token', token_type: 'ERC-20', name: address, symbol: address, address_hash: address, exchange_rate: exchangeRate,
});

describe('SearchResults', () => {
  afterEach(cleanup);

  it('keeps tokens without a price last in both sort directions', () => {
    header.mockReturnValue(null);
    row.mockReturnValue(null);
    mockUseSearchQuery.mockReturnValue({
      query: {
        data: { items: [ token('none', null), token('low', '1'), token('high', '20') ], next_page_params: null },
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

    const sortByValue = () => {
      row.mockClear();
      act(() => header.mock.calls.findLast(([ props ]) => props.sortField === 'value')?.[0].onSortToggle('value'));
      return row.mock.calls.map(([ props ]) => props.data.address_hash);
    };

    expect(sortByValue()).toEqual([ 'low', 'high', 'none' ]);
    expect(sortByValue()).toEqual([ 'high', 'low', 'none' ]);
  });
});
