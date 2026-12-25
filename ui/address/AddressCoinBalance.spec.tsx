// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AddressCoinBalance from './AddressCoinBalance';

const { chart, filter, mockUseApiQuery, mockUseQueryWithPages, mockUseRouter } = vi.hoisted(() => ({
  chart: vi.fn(),
  filter: vi.fn(),
  mockUseApiQuery: vi.fn(),
  mockUseQueryWithPages: vi.fn(),
  mockUseRouter: vi.fn(),
}));

vi.mock('next/router', () => ({ useRouter: mockUseRouter }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({}) }));
vi.mock('lib/api/useApiQuery', () => ({ 'default': mockUseApiQuery, getResourceKey: vi.fn() }));
vi.mock('lib/hooks/useIsMounted', () => ({ 'default': () => true }));
vi.mock('lib/socket/useSocketChannel', () => ({ 'default': () => undefined }));
vi.mock('lib/socket/useSocketMessage', () => ({ 'default': () => undefined }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({ 'default': mockUseQueryWithPages }));
vi.mock('ui/shared/SocketAlert', () => ({ 'default': () => null }));
vi.mock('./coinBalance/AddressCoinBalanceChart', () => ({ 'default': chart }));
vi.mock('./coinBalance/AddressCoinBalanceHistory', () => ({ 'default': () => null }));
vi.mock('./coinBalance/AddressCoinBalanceFilter', async(importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  'default': filter,
}));
vi.mock('@chakra-ui/react', () => ({ createListCollection: vi.fn() }));
vi.mock('toolkit/chakra/select', () => ({ [String('Select')]: () => null }));
vi.mock('ui/shared/entities/token/TokenEntity', () => ({ [String('Icon')]: () => null }));
vi.mock('ui/shared/NativeTokenIcon', () => ({ 'default': () => null }));

const HELD = { address_hash: '0xAbC', symbol: 'HELD', decimals: '6' };
const SOLD = { address_hash: '0xDeF', symbol: 'SOLD', decimals: '8' };

interface MockParams {
  tokenQuery?: { data?: typeof SOLD; isError?: boolean };
  isLoading?: boolean;
}

const mockQueries = ({ tokenQuery, isLoading = false }: MockParams = {}) => {
  mockUseApiQuery.mockImplementation((resource, { queryOptions }) => {
    if (resource === 'general:token') {
      return { isError: false, ...(queryOptions.enabled && tokenQuery) };
    }
    return { data: isLoading ? [] : [ { token: HELD } ], isPlaceholderData: isLoading };
  });
  // The history may be on a page that is still loading, or have failed.
  mockUseQueryWithPages.mockReturnValue({
    data: undefined,
    onFilterChange: vi.fn(),
    pagination: { page: 1 },
  });
};

const openWithFilter = (value?: string) => mockUseRouter.mockReturnValue({
  query: { hash: '0x1', ...(value && { token_contract_address_hash: value }) },
});

describe('AddressCoinBalance asset filter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chart.mockReturnValue(null);
    filter.mockReturnValue(null);
    mockQueries();
  });

  afterEach(cleanup);

  it('follows the URL when the user goes back', () => {
    openWithFilter('0xAbC');
    const { rerender } = render(<AddressCoinBalance/>);
    expect(chart.mock.lastCall?.[0].tokenFilter).toBe('0xAbC');

    openWithFilter();
    rerender(<AddressCoinBalance nativeExchangeRate="1"/>);
    expect(chart.mock.lastCall?.[0].tokenFilter).toBe('native');
    expect(filter.mock.lastCall?.[0].value).toBe('all');
  });

  it('selects a held token whatever the case of the hash in the URL', () => {
    openWithFilter('0xabc');
    render(<AddressCoinBalance/>);

    expect(filter.mock.lastCall?.[0].value).toBe('0xAbC');
    expect(chart.mock.lastCall?.[0].token).toBe(HELD);
  });

  it('looks up a token that is no longer held, whatever the state of the history', () => {
    mockQueries({ tokenQuery: { data: SOLD } });
    openWithFilter('0xdef');
    render(<AddressCoinBalance/>);

    expect(chart.mock.lastCall?.[0].token).toBe(SOLD);
    expect(filter.mock.lastCall?.[0].value).toBe('0xDeF');
    expect(filter.mock.lastCall?.[0].tokens).toEqual([ HELD, SOLD ]);
  });

  it('keeps the chart loading until the token is known', () => {
    mockQueries({ isLoading: true });
    openWithFilter('0xAbC');
    const { rerender } = render(<AddressCoinBalance/>);
    expect(chart.mock.lastCall?.[0].isTokenPending).toBe(true);

    mockQueries();
    rerender(<AddressCoinBalance nativeExchangeRate="1"/>);
    expect(chart.mock.lastCall?.[0].isTokenPending).toBe(false);
  });

  it('shows an error instead of values in the wrong unit when the token cannot be found', () => {
    mockQueries({ tokenQuery: { isError: true } });
    openWithFilter('0xdef');
    render(<AddressCoinBalance/>);

    expect(chart.mock.lastCall?.[0]).toMatchObject({ token: undefined, isTokenPending: false, isTokenError: true });
  });
});
