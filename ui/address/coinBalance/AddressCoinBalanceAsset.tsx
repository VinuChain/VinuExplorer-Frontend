import { Flex } from '@chakra-ui/react';
import React from 'react';

import type { AddressCoinBalanceHistoryItem } from 'types/api/address';

import config from 'configs/app';
import { currencyUnits } from 'lib/units';
import { Skeleton } from 'toolkit/chakra/skeleton';
import TokenEntity from 'ui/shared/entities/token/TokenEntity';
import NativeTokenIcon from 'ui/shared/NativeTokenIcon';

const nativeAssetLabel = (() => {
  const { name, currency } = config.chain;
  const ticker = currencyUnits.ether;
  const assetName = currency.name && currency.name !== ticker ? currency.name : name || ticker;
  return assetName === ticker ? ticker : `${ assetName } (${ ticker })`;
})();

interface Props extends Pick<AddressCoinBalanceHistoryItem, 'token'> {
  isLoading: boolean;
  maxW: string;
  noCopy?: boolean;
}

const AddressCoinBalanceAsset = ({ token, isLoading, maxW, noCopy }: Props) => {
  if (token) {
    return <TokenEntity token={ token } isLoading={ isLoading } fontWeight={ 700 } maxW={ maxW } noCopy={ noCopy }/>;
  }

  return (
    <Flex alignItems="center" columnGap={ 2 } minW={ 0 }>
      <NativeTokenIcon boxSize={ 5 } isLoading={ isLoading }/>
      <Skeleton loading={ isLoading } fontWeight={ 700 } overflow="hidden" textOverflow="ellipsis">
        { nativeAssetLabel }
      </Skeleton>
    </Flex>
  );
};

export default AddressCoinBalanceAsset;
