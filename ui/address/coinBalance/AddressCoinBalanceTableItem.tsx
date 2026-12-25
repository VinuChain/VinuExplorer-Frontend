import { Flex } from '@chakra-ui/react';
import React from 'react';

import type { AddressCoinBalanceHistoryItem } from 'types/api/address';
import type { ClusterChainConfig } from 'types/multichain';

import { currencyUnits } from 'lib/units';
import { TableCell, TableRow } from 'toolkit/chakra/table';
import BlockEntity from 'ui/shared/entities/block/BlockEntity';
import TxEntity from 'ui/shared/entities/tx/TxEntity';
import TimeWithTooltip from 'ui/shared/time/TimeWithTooltip';
import AssetValue from 'ui/shared/value/AssetValue';
import NativeCoinValue from 'ui/shared/value/NativeCoinValue';

import AddressCoinBalanceAsset from './AddressCoinBalanceAsset';
import AddressCoinBalanceDelta from './AddressCoinBalanceDelta';

type Props = AddressCoinBalanceHistoryItem & {
  page: number;
  isLoading: boolean;
  chainData?: ClusterChainConfig;
  nativeExchangeRate?: string | null;
};

const AddressCoinBalanceTableItem = (props: Props) => {
  const value = props.token ? (
    <AssetValue
      amount={ props.value }
      decimals={ props.token.decimals }
      exchangeRate={ props.token.exchange_rate }
      asset={ props.token.symbol || currencyUnits.ether }
      loading={ props.isLoading }
      color="text.secondary"
      maxW="230px"
      ml="auto"
    />
  ) : (
    <NativeCoinValue
      amount={ props.value }
      exchangeRate={ props.nativeExchangeRate }
      loading={ props.isLoading }
      color="text.secondary"
      maxW="230px"
      ml="auto"
    />
  );

  return (
    <TableRow>
      <TableCell isNumeric overflow="hidden">
        <Flex justifyContent="flex-end" maxW="100%" minW={ 0 }>
          <AddressCoinBalanceDelta
            delta={ props.delta }
            token={ props.token }
            isLoading={ props.isLoading }
            columnGap={ 1 }
            valueMaxW="140px"
          />
        </Flex>
      </TableCell>
      <TableCell overflow="hidden">
        <AddressCoinBalanceAsset token={ props.token } isLoading={ props.isLoading } maxW="230px"/>
      </TableCell>
      <TableCell isNumeric pr={ 1 } overflow="hidden">
        <Flex justifyContent="flex-end" maxW="100%" minW={ 0 }>
          { value }
        </Flex>
      </TableCell>
      <TableCell overflow="hidden">
        <BlockEntity
          isLoading={ props.isLoading }
          number={ props.block_number }
          noIcon={ !props.chainData }
          fontWeight={ 700 }
          chain={ props.chainData }
        />
      </TableCell>
      <TableCell overflow="hidden">
        { props.transaction_hash && (
          <TxEntity
            hash={ props.transaction_hash }
            isLoading={ props.isLoading }
            noIcon
            fontWeight={ 700 }
            maxW="142px"
          />
        ) }
      </TableCell>
      <TableCell overflow="hidden">
        <TimeWithTooltip
          timestamp={ props.block_timestamp }
          enableIncrement={ props.page === 1 }
          isLoading={ props.isLoading }
          color="text.secondary"
          display="inline-block"
        />
      </TableCell>
    </TableRow>
  );
};

export default React.memo(AddressCoinBalanceTableItem);
