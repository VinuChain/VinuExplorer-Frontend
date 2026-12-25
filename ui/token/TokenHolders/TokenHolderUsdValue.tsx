import BigNumber from 'bignumber.js';
import React from 'react';

import type { TokenInfo } from 'types/api/token';

import SimpleValue from 'ui/shared/value/SimpleValue';
import { DEFAULT_ACCURACY_USD } from 'ui/shared/value/utils';

interface Props {
  amount: string;
  token: TokenInfo;
  isLoading?: boolean;
}

const TokenHolderUsdValue = ({ amount, token, isLoading }: Props) => {
  // The amount is in base units, so without decimals the value would be wrong by many orders of magnitude.
  if (!token.exchange_rate || !token.decimals) {
    return <span>-</span>;
  }

  return (
    <SimpleValue
      value={ BigNumber(amount).div(BigNumber(10).pow(token.decimals)).times(token.exchange_rate) }
      accuracy={ DEFAULT_ACCURACY_USD }
      prefix="$"
      loading={ isLoading }
    />
  );
};

export default TokenHolderUsdValue;
