import { Flex } from '@chakra-ui/react';
import BigNumber from 'bignumber.js';
import React from 'react';

import config from 'configs/app';
import multichainConfig from 'configs/multichain';
import getItemIndex from 'lib/getItemIndex';
import { getTokenTypeName } from 'lib/token/tokenTypes';
import { Skeleton } from 'toolkit/chakra/skeleton';
import { TableCell, TableRow } from 'toolkit/chakra/table';
import { Tag } from 'toolkit/chakra/tag';
import AddressAddToWallet from 'ui/shared/address/AddressAddToWallet';
import type { EntityProps as AddressEntityProps } from 'ui/shared/entities/address/AddressEntity';
import AddressEntity from 'ui/shared/entities/address/AddressEntity';
import TokenEntity from 'ui/shared/entities/token/TokenEntity';
import EntityTag from 'ui/shared/EntityTags/EntityTag';
import SimpleValue from 'ui/shared/value/SimpleValue';
import { DEFAULT_ACCURACY_USD } from 'ui/shared/value/utils';
import TokenSocialLinks from 'ui/token/TokenSocialLinks';

import { getTokenLabelTags, type TokenWithMetadata } from './tokenLabelUtils';

type Props = {
  token: TokenWithMetadata;
  index: number;
  page: number;
  isLoading?: boolean;
};

const bridgedTokensFeature = config.features.bridgedTokens;

const TokensTableItem = ({
  token,
  page,
  index,
  isLoading,
}: Props) => {

  const {
    address_hash: addressHash,
    exchange_rate: exchangeRate,
    type,
    holders_count: holdersCount,
    circulating_market_cap: marketCap,
  } = token;

  const filecoinRobustAddress = 'filecoin_robust_address' in token ? token.filecoin_robust_address : undefined;
  const originalChainId = 'origin_chain_id' in token ? token.origin_chain_id : undefined;
  const chainInfos = 'chain_infos' in token ? token.chain_infos : undefined;

  const bridgedChainTag = bridgedTokensFeature.isEnabled ?
    bridgedTokensFeature.chains.find(({ id }) => id === originalChainId)?.short_title :
    undefined;

  const labelTags = getTokenLabelTags(token);

  const tokenAddress: AddressEntityProps['address'] = {
    hash: addressHash,
    filecoin: {
      robust: filecoinRobustAddress,
    },
    name: '',
    is_contract: true,
    is_verified: false,
    ens_domain_name: null,
    implementations: null,
  };

  const chainInfo = React.useMemo(() => {
    if (!chainInfos) {
      return;
    }

    const chainId = Object.keys(chainInfos)[0];
    const chain = multichainConfig()?.chains.find((chain) => chain.id === chainId);
    return chain;
  }, [ chainInfos ]);

  // the control is hidden when the chain of the row is unknown, because it would use the wrong network
  const canAddToWallet = !chainInfos || Boolean(chainInfo);

  return (
    <TableRow className="group">
      <TableCell py={ 3 }>
        <Flex alignItems="flex-start" minW={ 0 }>
          <Skeleton
            loading={ isLoading }
            textStyle="sm"
            fontWeight={ 600 }
            mr={ 2 }
            minW="24px"
          >
            { getItemIndex(index, page) }
          </Skeleton>
          <Flex overflow="hidden" flexDir="column" rowGap={ 1 } minW={ 0 }>
            <Flex alignItems="center" columnGap={ 2 } minW={ 0 }>
              <TokenEntity
                token={ token }
                chain={ chainInfo }
                isLoading={ isLoading }
                jointSymbol
                noCopy
                w="auto"
                textStyle="sm"
                fontWeight="700"
              />
              <TokenSocialLinks
                socials={ 'socials' in token ? token.socials : undefined }
                fields={ [ 'website', 'twitter', 'telegram', 'coingecko', 'coinmarketcap' ] }
                boxSize={ 4 }
              />
            </Flex>
            <Flex columnGap={ 2 } py={ 1 } alignItems="center" minW={ 0 }>
              <AddressEntity
                address={ tokenAddress }
                isLoading={ isLoading }
                noIcon
                truncation="none"
                textStyle="sm"
                fontWeight={ 500 }
              />
              { canAddToWallet && (
                <AddressAddToWallet
                  token={ token }
                  chain={ chainInfo }
                  isLoading={ isLoading }
                  iconSize={ 5 }
                  opacity={ 0 }
                  _groupHover={{ opacity: 1 }}
                />
              ) }
            </Flex>
            <Flex columnGap={ 1 } minW={ 0 }>
              <Tag loading={ isLoading }>{ getTokenTypeName(type) }</Tag>
              { bridgedChainTag && <Tag loading={ isLoading }>{ bridgedChainTag }</Tag> }
            </Flex>
          </Flex>
        </Flex>
      </TableCell>
      <TableCell py={ 3 } verticalAlign="middle">
        { labelTags.map((tag) => (
          <EntityTag
            key={ tag.slug }
            data={ tag }
            addressHash={ addressHash }
            isLoading={ isLoading }
            mr={ 1 }
            mb={ 1 }
          />
        )) }
      </TableCell>
      <TableCell py={ 3 } isNumeric whiteSpace="nowrap">
        { exchangeRate ? (
          <SimpleValue
            value={ BigNumber(exchangeRate) }
            accuracy={ 4 }
            loading={ isLoading }
            prefix="$"
            w="100%"
            justifyContent="flex-end"
          />
        ) : null }
      </TableCell>
      <TableCell py={ 3 } isNumeric whiteSpace="nowrap">
        { marketCap && (
          <SimpleValue
            value={ BigNumber(marketCap) }
            loading={ isLoading }
            prefix="$"
            accuracy={ DEFAULT_ACCURACY_USD }
            w="100%"
            justifyContent="flex-end"
          />
        ) }
      </TableCell>
      <TableCell py={ 3 } isNumeric whiteSpace="nowrap">
        <Skeleton
          loading={ isLoading }
          display="inline-block"
        >
          { Number(holdersCount).toLocaleString() }
        </Skeleton>
      </TableCell>
    </TableRow>
  );
};

export default TokensTableItem;
