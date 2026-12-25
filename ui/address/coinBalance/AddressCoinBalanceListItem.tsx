import { Flex } from '@chakra-ui/react';
import React from 'react';

import type { AddressCoinBalanceHistoryItem } from 'types/api/address';
import type { ClusterChainConfig } from 'types/multichain';

import { currencyUnits } from 'lib/units';
import { Skeleton } from 'toolkit/chakra/skeleton';
import BlockEntity from 'ui/shared/entities/block/BlockEntity';
import TxEntity from 'ui/shared/entities/tx/TxEntity';
import ListItemMobile from 'ui/shared/ListItemMobile/ListItemMobile';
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

const AddressCoinBalanceListItem = (props: Props) => {
  const totalBalance = props.token ? (
    <AssetValue
      amount={ props.value }
      decimals={ props.token.decimals }
      exchangeRate={ props.token.exchange_rate }
      asset={ props.token.symbol || currencyUnits.ether }
      loading={ props.isLoading }
      alignItems="flex-start"
      maxW="100%"
    />
  ) : (
    <NativeCoinValue
      amount={ props.value }
      exchangeRate={ props.nativeExchangeRate }
      loading={ props.isLoading }
      maxW="100%"
    />
  );

  return (
    <ListItemMobile rowGap={ 2 }>
      <Flex w="100%" minW={ 0 }>
        <AddressCoinBalanceDelta delta={ props.delta } token={ props.token } isLoading={ props.isLoading } valueMaxW="100%"/>
      </Flex>
      <Flex columnGap={ 2 } w="100%" alignItems="center" minW={ 0 }>
        <Skeleton loading={ props.isLoading } fontWeight={ 500 } flexShrink={ 0 }>Asset</Skeleton>
        <Flex minW={ 0 } flex="1">
          <AddressCoinBalanceAsset token={ props.token } isLoading={ props.isLoading } maxW="100%" noCopy/>
        </Flex>
      </Flex>
      <Flex columnGap={ 2 } w="100%" alignItems="flex-start" minW={ 0 }>
        <Skeleton loading={ props.isLoading } fontWeight={ 500 } flexShrink={ 0 }>Balance</Skeleton>
        <Flex minW={ 0 } flex="1">
          { totalBalance }
        </Flex>
      </Flex>
      <Flex columnGap={ 2 } w="100%">
        <Skeleton loading={ props.isLoading } fontWeight={ 500 } flexShrink={ 0 }>Block</Skeleton>
        <BlockEntity
          isLoading={ props.isLoading }
          number={ props.block_number }
          noIcon={ !props.chainData }
          fontWeight={ 700 }
          chain={ props.chainData }
        />
      </Flex>
      { props.transaction_hash && (
        <Flex columnGap={ 2 } w="100%" minW={ 0 }>
          <Skeleton loading={ props.isLoading } fontWeight={ 500 } flexShrink={ 0 }>Txid</Skeleton>
          <TxEntity
            hash={ props.transaction_hash }
            isLoading={ props.isLoading }
            noIcon
            fontWeight={ 700 }
            maxW="100%"
          />
        </Flex>
      ) }
      <Flex columnGap={ 2 } w="100%">
        <Skeleton loading={ props.isLoading } fontWeight={ 500 } flexShrink={ 0 }>Age</Skeleton>
        <TimeWithTooltip
          timestamp={ props.block_timestamp }
          enableIncrement={ props.page === 1 }
          isLoading={ props.isLoading }
          color="text.secondary"
        />
      </Flex>
    </ListItemMobile>
  );
};

export default React.memo(AddressCoinBalanceListItem);
