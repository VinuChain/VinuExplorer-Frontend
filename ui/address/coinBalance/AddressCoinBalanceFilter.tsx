import { createListCollection } from '@chakra-ui/react';
import React from 'react';

import type { AddressTokenBalance } from 'types/api/address';
import type { TokenInfo } from 'types/api/token';

import config from 'configs/app';
import type { SelectOption } from 'toolkit/chakra/select';
import { Select } from 'toolkit/chakra/select';
import * as TokenEntity from 'ui/shared/entities/token/TokenEntity';
import NativeTokenIcon from 'ui/shared/NativeTokenIcon';

export const ALL_ASSETS_FILTER = 'all';
export const NATIVE_ASSET_FILTER = 'native';

interface Props {
  // A token address, or one of the two filters above.
  value: string;
  tokens: Array<TokenInfo>;
  isLoading?: boolean;
  onChange: (value: string) => void;
}

export function getUniqueBalanceTokens(tokenBalances: Array<AddressTokenBalance> | undefined) {
  const tokensByAddress = new Map<string, TokenInfo>();

  tokenBalances?.forEach(({ token }) => {
    tokensByAddress.set(token.address_hash.toLowerCase(), token);
  });

  return Array.from(tokensByAddress.values());
}

const AddressCoinBalanceFilter = ({ value, tokens, isLoading, onChange }: Props) => {
  const collection = React.useMemo(() => {
    const tokenOptions: Array<SelectOption> = tokens.map((token) => ({
      value: token.address_hash,
      label: token.symbol || token.name || token.address_hash,
      icon: <TokenEntity.Icon token={ token }/>,
    }));
    const isKnownValue = [ ALL_ASSETS_FILTER, NATIVE_ASSET_FILTER, ...tokens.map((token) => token.address_hash) ].includes(value);

    return createListCollection<SelectOption>({
      items: [
        {
          value: ALL_ASSETS_FILTER,
          label: 'All assets',
        },
        {
          value: NATIVE_ASSET_FILTER,
          label: config.chain.currency.symbol || 'Native coin',
          icon: <NativeTokenIcon boxSize={ 5 } mr={ 2 }/>,
        },
        ...tokenOptions,
        // The token in the URL could not be loaded, but the page is still filtered by it.
        ...(isKnownValue ? [] : [ { value, label: value } ]),
      ],
    });
  }, [ tokens, value ]);

  const handleValueChange = React.useCallback(({ value }: { value: Array<string> }) => {
    onChange(value[0] || ALL_ASSETS_FILTER);
  }, [ onChange ]);

  return (
    <Select
      collection={ collection }
      placeholder="Asset"
      value={ [ value ] }
      onValueChange={ handleValueChange }
      loading={ isLoading }
      size="sm"
      w={{ base: '100%', lg: '280px' }}
      mb={ 6 }
    />
  );
};

export default React.memo(AddressCoinBalanceFilter);
