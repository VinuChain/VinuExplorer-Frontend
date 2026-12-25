// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import React from 'react';

import type { AdvancedFilterParams } from 'types/api/advancedFilter';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AdvancedFilter from './AdvancedFilter';

type HandleFilterChange = (field: keyof AdvancedFilterParams, value: unknown) => void;

const { page } = vi.hoisted(() => ({
  page: {
    query: {} as Record<string, string>,
    requested: {} as AdvancedFilterParams,
    exported: {} as AdvancedFilterParams,
    onFilterChange: vi.fn(),
    changeFilter: (() => {}) as HandleFilterChange,
  },
}));

vi.mock('next/router', () => ({ useRouter: () => ({ query: page.query, pathname: '/advanced-filter', replace: vi.fn() }) }));
vi.mock('lib/address/useAddressesMetadata', () => ({ 'default': () => ({ getMetadata: () => undefined }) }));
vi.mock('lib/api/useApiQuery', () => ({ 'default': () => ({}) }));
vi.mock('lib/contexts/multichain', () => ({ useMultichainContext: () => null }));
vi.mock('stubs/advancedFilter', () => ({ ADVANCED_FILTER_ITEM: {} }));
vi.mock('stubs/utils', () => ({ generateListStub: () => ({}) }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({
  'default': ({ filters }: { filters: AdvancedFilterParams }) => {
    page.requested = filters;
    return { data: { items: [] }, isError: false, isLoading: false, isPlaceholderData: false, pagination: {}, onFilterChange: page.onFilterChange };
  },
}));
vi.mock('ui/advancedFilter/FilterByColumn', () => ({
  'default': ({ handleFilterChange }: { handleFilterChange: HandleFilterChange }) => {
    page.changeFilter = handleFilterChange;
    return null;
  },
}));
vi.mock('ui/advancedFilter/ExportCSV', () => ({
  'default': ({ filters }: { filters: AdvancedFilterParams }) => {
    page.exported = filters;
    return null;
  },
}));
vi.mock('ui/advancedFilter/ColumnsButton', () => ({ 'default': () => null }));
vi.mock('ui/advancedFilter/ItemByColumn', () => ({ 'default': () => null }));
vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('Box')]: Block, [String('Text')]: Block, [String('Flex')]: Block, [String('HStack')]: Block, chakra: { span: Block } };
});
vi.mock('lib/contexts/addressHighlight', () => ({ [String('AddressHighlightProvider')]: ({ children }: { children?: React.ReactNode }) => children }));
vi.mock('toolkit/chakra/link', () => ({ [String('Link')]: () => null }));
vi.mock('toolkit/chakra/tag', () => ({ [String('Tag')]: () => null }));
vi.mock('toolkit/chakra/table', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return Object.fromEntries([ 'Body', 'Cell', 'ColumnHeader', 'HeaderSticky', 'Root', 'Row' ].map((name) => [ `Table${ name }`, Block ]));
});
vi.mock('ui/shared/ActionBar', () => ({ 'default': ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('ui/shared/DataListDisplay', () => ({
  'default': ({ children, actionBar }: { children?: React.ReactNode; actionBar?: React.ReactNode }) => <div>{ actionBar }{ children }</div>,
}));
vi.mock('ui/shared/externalChains/ChainIcon', () => ({ 'default': () => null }));
vi.mock('ui/shared/IconSvg', () => ({ 'default': () => null }));
vi.mock('ui/shared/Page/PageTitle', () => ({ 'default': () => null }));
vi.mock('ui/shared/pagination/Pagination', () => ({ 'default': () => null }));
vi.mock('ui/shared/time/TimeFormatToggle', () => ({ 'default': () => null }));

const A = '0x1111111111111111111111111111111111111111';
const B = '0x2222222222222222222222222222222222222222';

describe('AdvancedFilter address relation', () => {
  beforeEach(() => {
    page.onFilterChange.mockClear();
    page.query = { from_address_hashes_to_include: A, to_address_hashes_to_include: A };
  });

  afterEach(cleanup);

  it('matches either side again after a second address is added and removed', () => {
    render(<AdvancedFilter/>);
    expect(page.requested.address_relation).toBeUndefined();

    act(() => page.changeFilter('to_address_hashes_to_include', [ A, B ]));
    expect(page.requested.address_relation).toBe('and');
    expect(page.exported.address_relation).toBe('and');

    act(() => page.changeFilter('to_address_hashes_to_include', [ A ]));
    expect(page.requested.address_relation).toBeUndefined();
    expect(page.exported.address_relation).toBeUndefined();
  });

  it('keeps the relation the user picked', () => {
    page.query = { from_address_hashes_to_include: A, to_address_hashes_to_include: B };
    render(<AdvancedFilter/>);
    act(() => page.changeFilter('address_relation', 'or'));
    expect(page.requested.address_relation).toBe('or');
    expect(page.onFilterChange.mock.lastCall?.[0]).toMatchObject({ address_relation: 'or' });
  });
});
