import { Box } from '@chakra-ui/react';
import React, { useMemo } from 'react';

import type { TokenInfo } from 'types/api/token';

import useAddressesMetadata from 'lib/address/useAddressesMetadata';
import getItemIndex from 'lib/getItemIndex';
import useIsMobile from 'lib/hooks/useIsMobile';
import useIsMounted from 'lib/hooks/useIsMounted';
import AddressCsvExportLink from 'ui/address/AddressCsvExportLink';
import ActionBar from 'ui/shared/ActionBar';
import DataFetchAlert from 'ui/shared/DataFetchAlert';
import DataListDisplay from 'ui/shared/DataListDisplay';
import Pagination from 'ui/shared/pagination/Pagination';
import type { QueryWithPagesResult } from 'ui/shared/pagination/useQueryWithPages';

import TokenHoldersAnalytics from './TokenHoldersAnalytics';
import TokenHoldersList from './TokenHoldersList';
import TokenHoldersSummaryLine from './TokenHoldersSummaryLine';
import TokenHoldersTable from './TokenHoldersTable';

const TABS_HEIGHT = 88;

type Props = {
  token?: TokenInfo;
  holdersQuery: QueryWithPagesResult<'general:token_holders'>;
  // Fixed page size of the backing API resource. Token holders use 50/page;
  // token-instance holders use 10/page. Required so the rank-offset math
  // works on every consumer — hard-coding 50 here would mis-number ranks on
  // the token-instance route (page 2 would start at 51 instead of 11).
  pageSize: number;
  // The charts, the holder count, the supply and the exports describe the whole collection, so a single instance leaves them out.
  isTokenInstance?: boolean;
  shouldRender?: boolean;
  tabsHeight?: number;
};

const TokenHolders = ({ holdersQuery, token, pageSize, isTokenInstance, shouldRender = true, tabsHeight = TABS_HEIGHT }: Props) => {
  const isMobile = useIsMobile();
  const isMounted = useIsMounted();

  const items = holdersQuery.data?.items;

  const hashesForMetadata = useMemo(
    () => (items ?? []).map((i) => i.address.hash),
    [ items ],
  );
  const { getMetadata } = useAddressesMetadata(hashesForMetadata, !holdersQuery.isPlaceholderData);

  const enrichedItems = useMemo(() => {
    if (!items) return items;
    return items.map((i) => ({
      ...i,
      address: { ...i.address, metadata: getMetadata(i.address.hash) ?? i.address.metadata },
    }));
  }, [ items, getMetadata ]);

  // Without a supply, the table and the list leave out the percentage.
  const listToken = useMemo(() => token && isTokenInstance ? { ...token, total_supply: null } : token, [ token, isTokenInstance ]);

  if (!isMounted || !shouldRender) {
    return null;
  }

  if (holdersQuery.isError) {
    return <DataFetchAlert/>;
  }

  const actionBar = isMobile && holdersQuery.pagination.isVisible && (
    <ActionBar mt={ -6 }>
      { token && !isTokenInstance && (
        <AddressCsvExportLink
          address={ token.address_hash }
          params={{ type: 'holders' }}
          isLoading={ holdersQuery.pagination.isLoading }
        />
      ) }
      <Pagination ml="auto" { ...holdersQuery.pagination }/>
    </ActionBar>
  );

  // 0-based offset to the first row on this page. Derived from the
  // resource's fixed `pageSize`, NOT from `enrichedItems.length` — using the
  // item count breaks ranks on the last (short) page (e.g. 5 items on page 3
  // would otherwise restart numbering from 11 instead of 101).
  const pageStartIndex = getItemIndex(0, holdersQuery.pagination.page, pageSize) - 1;
  const loadedCount = pageStartIndex + (enrichedItems?.length ?? 0);

  const content = enrichedItems && token && listToken ? (
    <>
      { !isTokenInstance && (
        <>
          <TokenHoldersAnalytics hash={ token.address_hash } isLoading={ holdersQuery.pagination.isLoading }/>
          <TokenHoldersSummaryLine
            loadedCount={ loadedCount }
            totalCount={ token.holders_count ? Number(token.holders_count) : undefined }
          />
        </>
      ) }
      <Box display={{ base: 'none', lg: 'block' }}>
        <TokenHoldersTable
          data={ enrichedItems }
          token={ listToken }
          top={ tabsHeight }
          isLoading={ holdersQuery.isPlaceholderData }
          pageStartIndex={ pageStartIndex }
        />
      </Box>
      <Box display={{ base: 'block', lg: 'none' }}>
        <TokenHoldersList
          data={ enrichedItems }
          token={ listToken }
          isLoading={ holdersQuery.isPlaceholderData }
          pageStartIndex={ pageStartIndex }
        />
      </Box>
    </>
  ) : null;

  return (
    <DataListDisplay
      isError={ holdersQuery.isError }
      itemsNum={ enrichedItems?.length }
      emptyText="There are no holders for this token."
      actionBar={ actionBar }
    >
      { content }
    </DataListDisplay>
  );
};

export default TokenHolders;
