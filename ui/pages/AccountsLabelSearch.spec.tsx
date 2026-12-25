// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AccountsLabelSearch from './AccountsLabelSearch';

type TableProps<Item> = { items: Array<{ item: Item }>; onSortToggle?: (field: string) => void };
type TokenItem = { address_hash: string };

const { mockUseRouter, mockUseQueryWithPages, addressTable, tokenTable } = vi.hoisted(() => ({
  mockUseRouter: vi.fn(),
  mockUseQueryWithPages: vi.fn(),
  addressTable: vi.fn(),
  tokenTable: vi.fn(),
}));

vi.mock('next/router', () => ({ useRouter: mockUseRouter }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({ 'default': mockUseQueryWithPages }));
vi.mock('lib/address/useAddressesMetadata', () => ({ 'default': () => ({ getMetadata: () => undefined }) }));

vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('Box')]: Block, [String('Flex')]: Block, chakra: { span: Block, p: Block } };
});
vi.mock('toolkit/chakra/link', () => ({
  [String('Link')]: ({ children, href }: { children?: React.ReactNode; href?: string }) => <a href={ href }>{ children }</a>,
}));
vi.mock('toolkit/chakra/skeleton', () => ({ [String('Skeleton')]: () => null }));
vi.mock('ui/shared/ActionBar', () => ({ [String('ACTION_BAR_HEIGHT_DESKTOP')]: 0 }));
vi.mock('ui/shared/EntityTags/EntityTag', () => ({ 'default': () => null }));
vi.mock('ui/shared/StickyPaginationWithText', () => ({ 'default': () => null }));
vi.mock('ui/shared/Page/PageTitle', () => ({ 'default': ({ secondRow }: { secondRow?: React.ReactNode }) => <div>{ secondRow }</div> }));
vi.mock('ui/shared/DataListDisplay', () => ({ 'default': ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('ui/addressesLabelSearch/AddressesLabelSearchListItem', () => ({ 'default': () => null }));
vi.mock('ui/addressesLabelSearch/TokenLabelSearchListItem', () => ({ 'default': () => null }));
vi.mock('ui/addressesLabelSearch/AddressesLabelSearchTable', () => ({ 'default': addressTable }));
vi.mock('ui/addressesLabelSearch/TokenLabelSearchTable', () => ({ 'default': tokenTable }));

const tag = (tagType: string, name: string, tagUrl?: string) => ({ tagType, name, slug: name, ordinal: 0, meta: tagUrl ? { tagUrl } : null });

const renderPage = (query: Record<string, string>, items: Array<unknown>) => {
  mockUseRouter.mockReturnValue({ query, isReady: true });
  mockUseQueryWithPages.mockReturnValue({
    data: { items, next_page_params: null },
    isError: false,
    isPlaceholderData: false,
    pagination: { page: 1, isVisible: false },
  });
  return render(<AccountsLabelSearch/>);
};

const sortTokensBy = (field: string) => act(() => (tokenTable.mock.lastCall?.[0] as TableProps<TokenItem>).onSortToggle?.(field));
const getTokenOrder = () => (tokenTable.mock.lastCall?.[0] as TableProps<TokenItem>).items.map(({ item }) => item.address_hash);

const sortAddressesBy = (field: string) => {
  const getProps = () => addressTable.mock.lastCall?.[0] as TableProps<{ hash: string }>;
  act(() => getProps().onSortToggle?.(field));
  return getProps().items.map(({ item }) => item.hash);
};

const memeQuery = { slug: '_category', tagType: 'meme', tagName: 'Meme' };

describe('AccountsLabelSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    addressTable.mockReturnValue(null);
    tokenTable.mockReturnValue(null);
  });

  afterEach(cleanup);

  it('keeps rows without a value last in both sort directions', () => {
    renderPage(memeQuery, [
      { address_hash: 'none', exchange_rate: null },
      { address_hash: 'low', exchange_rate: '1' },
      { address_hash: 'high', exchange_rate: '20' },
    ]);

    sortTokensBy('price');
    expect(getTokenOrder()).toEqual([ 'low', 'high', 'none' ]);

    sortTokensBy('price');
    expect(getTokenOrder()).toEqual([ 'high', 'low', 'none' ]);
  });

  it('sorts websites by the domain on screen, including one that comes from a tag', () => {
    renderPage(memeQuery, [
      { address_hash: 'c', socials: { website: 'http://c.example' } },
      { address_hash: 'b', metadata: { tags: [ tag('meme', 'Meme', 'https://b.example') ] } },
      { address_hash: 'a', socials: { website: 'https://a.example' } },
    ]);

    sortTokensBy('website');
    expect(getTokenOrder()).toEqual([ 'a', 'b', 'c' ]);
  });

  it('sorts token labels by the category on the chip', () => {
    renderPage(memeQuery, [
      { address_hash: 'stablecoin', metadata: { tags: [ tag('stablecoin', 'AAA') ] } },
      { address_hash: 'meme', metadata: { tags: [ tag('meme', 'ZZZ') ] } },
    ]);

    sortTokensBy('label');
    expect(getTokenOrder()).toEqual([ 'meme', 'stablecoin' ]);
  });

  it('ignores name tags, which have no chip, when it sorts addresses by label', () => {
    renderPage({ slug: '_category', tagType: 'project', tagName: 'Project' }, [
      { hash: 'protocol', metadata: { tags: [ tag('name', 'AAA'), tag('protocol', 'BBB') ] } },
      { hash: 'exchange', metadata: { tags: [ tag('name', 'ZZZ'), tag('exchange', 'CCC') ] } },
    ]);

    expect(sortAddressesBy('label')).toEqual([ 'exchange', 'protocol' ]);
  });

  it('sorts addresses by the name on screen, or by the hash if there is none', () => {
    renderPage({ slug: '_category', tagType: 'exchange', tagName: 'Exchange' }, [
      { hash: '0x11', metadata: { tags: [ tag('exchange', 'Zebra') ] } },
      { hash: '0x22', metadata: { tags: [ tag('exchange', 'Beta') ] }, implementations: [ { address_hash: '0x5', name: 'Middle' } ] },
      { hash: '0x33', metadata: { tags: [ tag('exchange', 'Exchange') ] } },
      { hash: '0x44', metadata: { tags: [ tag('exchange', 'Alpha') ] } },
    ]);

    expect(sortAddressesBy('address')).toEqual([ '0x33', '0x44', '0x22', '0x11' ]);
  });

  it('opens the accounts list on its first page', () => {
    renderPage({ ...memeQuery, page: '3', next_page_params: '%7B%22token%22%3A1%7D' }, []);

    const href = screen.getByText('Accounts').getAttribute('href') ?? '';
    const url = new URL(href, 'http://localhost/accounts/label/_category');
    expect(url.pathname).toBe('/accounts/label/_category');
    expect(Object.fromEntries(url.searchParams)).toEqual({ tagType: 'meme', tagName: 'Meme', view: 'accounts' });
  });
});
