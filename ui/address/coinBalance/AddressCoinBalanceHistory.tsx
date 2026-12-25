import { Box } from '@chakra-ui/react';
import type { UseQueryResult } from '@tanstack/react-query';
import React from 'react';

import type { AddressCoinBalanceHistoryItem, AddressCoinBalanceHistoryResponse } from 'types/api/address';
import type { PaginationParams } from 'ui/shared/pagination/types';

import type { ResourceError } from 'lib/api/resources';
import { useMultichainContext } from 'lib/contexts/multichain';
import { TableBody, TableColumnHeader, TableHeaderSticky, TableRoot, TableRow } from 'toolkit/chakra/table';
import ActionBar from 'ui/shared/ActionBar';
import DataListDisplay from 'ui/shared/DataListDisplay';
import Pagination from 'ui/shared/pagination/Pagination';
import TimeFormatToggle from 'ui/shared/time/TimeFormatToggle';

import { NATIVE_ASSET_FILTER } from './AddressCoinBalanceFilter';
import AddressCoinBalanceListItem from './AddressCoinBalanceListItem';
import AddressCoinBalanceTableItem from './AddressCoinBalanceTableItem';

interface Props {
  query: UseQueryResult<AddressCoinBalanceHistoryResponse, ResourceError<unknown>> & {
    pagination: PaginationParams;
  };
  nativeExchangeRate?: string | null;
}

const COLUMN_WIDTHS = [ '170px', '240px', '230px', '120px', '160px', '160px' ];

const getItemKey = (item: AddressCoinBalanceHistoryItem, index?: number) =>
  [ item.block_number, item.token?.address_hash || NATIVE_ASSET_FILTER, item.token_id, index ].join(':');

const AddressCoinBalanceHistory = ({ query, nativeExchangeRate }: Props) => {
  const multichainContext = useMultichainContext();
  const chainData = multichainContext?.chain;

  const content = query.data?.items ? (
    <>
      <Box hideBelow="lg" maxW="100%" overflowX="auto">
        <TableRoot minW="1080px">
          <colgroup>
            { COLUMN_WIDTHS.map((width, index) => <col key={ index } style={{ width }}/>) }
          </colgroup>
          <TableHeaderSticky top={ 0 }>
            <TableRow>
              <TableColumnHeader isNumeric>Delta</TableColumnHeader>
              <TableColumnHeader>Asset</TableColumnHeader>
              <TableColumnHeader isNumeric pr={ 1 }>Balance</TableColumnHeader>
              <TableColumnHeader>Block</TableColumnHeader>
              <TableColumnHeader>Txid</TableColumnHeader>
              <TableColumnHeader>
                Age
                <TimeFormatToggle/>
              </TableColumnHeader>
            </TableRow>
          </TableHeaderSticky>
          <TableBody>
            { query.data.items.map((item, index) => (
              <AddressCoinBalanceTableItem
                key={ getItemKey(item, query.isPlaceholderData ? index : undefined) }
                { ...item }
                page={ query.pagination.page }
                isLoading={ query.isPlaceholderData }
                chainData={ chainData }
                nativeExchangeRate={ nativeExchangeRate }
              />
            )) }
          </TableBody>
        </TableRoot>
      </Box>
      <Box hideFrom="lg">
        { query.data.items.map((item, index) => (
          <AddressCoinBalanceListItem
            key={ getItemKey(item, query.isPlaceholderData ? index : undefined) }
            { ...item }
            page={ query.pagination.page }
            isLoading={ query.isPlaceholderData }
            chainData={ chainData }
            nativeExchangeRate={ nativeExchangeRate }
          />
        )) }
      </Box>
    </>
  ) : null;

  const actionBar = query.pagination.isVisible ? (
    <ActionBar mt={ -6 }>
      <Pagination ml="auto" { ...query.pagination }/>
    </ActionBar>
  ) : null;

  return (
    <DataListDisplay
      mt={ 8 }
      isError={ query.isError }
      itemsNum={ query.data?.items.length }
      emptyText="There is no coin balance history for this address."
      actionBar={ actionBar }
    >
      { content }
    </DataListDisplay>
  );
};

export default React.memo(AddressCoinBalanceHistory);
