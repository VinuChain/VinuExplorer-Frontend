import BigNumber from 'bignumber.js';

import { getAddressDisplayName } from 'ui/shared/entities/address/utils';
import { getAddressLabelTags, getTagText } from 'ui/shared/EntityTags/utils';
import type { SortValue } from 'ui/shared/sort/sortRankedRows';

import type { AddressesLabelSearchRow, AddressesLabelSearchSortField } from './AddressesLabelSearchTable';
import type { TokenLabelSearchRow, TokenLabelSearchSortField } from './TokenLabelSearchTable';
import { getTokenLabelWebsite } from './tokenLabelUtils';

export function getAddressLabelSortValue({ item, rank }: AddressesLabelSearchRow, field: AddressesLabelSearchSortField): SortValue {
  switch (field) {
    case 'rank':
      return rank;
    case 'address':
      return getAddressDisplayName(item) || item.hash;
    case 'label':
      return getAddressLabelTags(item.metadata?.tags, { withGeneric: true }).map((tag) => getTagText(tag, 'category')).join(' ');
    case 'balance':
      return item.coin_balance ? BigNumber(item.coin_balance) : null;
    case 'txns':
      return item.transactions_count ? BigNumber(item.transactions_count) : null;
  }
}

export function getTokenLabelSortValue({ item, rank }: TokenLabelSearchRow, field: TokenLabelSearchSortField): SortValue {
  switch (field) {
    case 'rank':
      return rank;
    case 'address':
      return item.address_hash;
    case 'name':
      return `${ item.name || '' } ${ item.symbol || '' }`.trim();
    case 'label':
      return getAddressLabelTags(item.metadata?.tags).map((tag) => getTagText(tag, 'category')).join(' ');
    case 'price':
      return item.exchange_rate ? BigNumber(item.exchange_rate) : null;
    case 'market_cap':
      return item.circulating_market_cap ? BigNumber(item.circulating_market_cap) : null;
    case 'holders':
      return item.holders_count ? BigNumber(item.holders_count) : null;
    case 'website':
      return getTokenLabelWebsite(item)?.domain;
  }
}
