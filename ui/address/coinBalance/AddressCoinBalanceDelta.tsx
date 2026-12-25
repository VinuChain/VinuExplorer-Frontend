import type { StatRootProps } from '@chakra-ui/react';
import { Stat } from '@chakra-ui/react';
import BigNumber from 'bignumber.js';
import React from 'react';

import type { AddressCoinBalanceHistoryItem } from 'types/api/address';

import { currencyUnits } from 'lib/units';
import { Skeleton } from 'toolkit/chakra/skeleton';
import { ZERO } from 'toolkit/utils/consts';
import SimpleValue from 'ui/shared/value/SimpleValue';
import { WEI_DECIMALS } from 'ui/shared/value/utils';

interface Props extends Pick<AddressCoinBalanceHistoryItem, 'delta' | 'token'>, Pick<StatRootProps, 'columnGap'> {
  isLoading: boolean;
  valueMaxW: string;
}

const AddressCoinBalanceDelta = ({ delta, token, isLoading, columnGap, valueMaxW }: Props) => {
  const decimals = token ? Number(token.decimals ?? 0) : WEI_DECIMALS;
  const deltaBn = BigNumber(delta).div(BigNumber(10).pow(decimals));
  const isPositive = deltaBn.gte(ZERO);

  return (
    <Skeleton loading={ isLoading } maxW="100%" overflow="hidden">
      <Stat.Root
        display="inline-flex"
        alignItems="center"
        columnGap={ columnGap }
        maxW="100%"
        flexGrow="0"
        colorPalette={ isPositive ? 'green' : 'red' }
        size="sm"
      >
        { isPositive ? <Stat.UpIndicator flexShrink={ 0 }/> : <Stat.DownIndicator flexShrink={ 0 }/> }
        <Stat.ValueText fontWeight={ 600 } maxW={ valueMaxW } overflow="hidden" display="inline-flex" columnGap={ 1 }>
          <SimpleValue value={ deltaBn } loading={ isLoading }/>
          <Skeleton loading={ isLoading } flexShrink={ 0 }>
            { token?.symbol || currencyUnits.ether }
          </Skeleton>
        </Stat.ValueText>
      </Stat.Root>
    </Skeleton>
  );
};

export default AddressCoinBalanceDelta;
