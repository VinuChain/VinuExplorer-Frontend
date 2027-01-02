import { Flex, HStack, Grid, GridItem } from '@chakra-ui/react';
import BigNumber from 'bignumber.js';
import React from 'react';

import config from 'configs/app';
import multichainConfig from 'configs/multichain';
import getItemIndex from 'lib/getItemIndex';
import { getTokenTypeName } from 'lib/token/tokenTypes';
import { Skeleton } from 'toolkit/chakra/skeleton';
import { Tag } from 'toolkit/chakra/tag';
import AddressAddToWallet from 'ui/shared/address/AddressAddToWallet';
import AddressEntity from 'ui/shared/entities/address/AddressEntity';
import TokenEntity from 'ui/shared/entities/token/TokenEntity';
import EntityTag from 'ui/shared/EntityTags/EntityTag';
import ListItemMobile from 'ui/shared/ListItemMobile/ListItemMobile';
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

const TokensListItem = ({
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

  const originalChainId = 'origin_chain_id' in token ? token.origin_chain_id : undefined;
  const chainInfos = 'chain_infos' in token ? token.chain_infos : undefined;

  const bridgedChainTag = bridgedTokensFeature.isEnabled ?
    bridgedTokensFeature.chains.find(({ id }) => id === originalChainId)?.short_title :
    undefined;

  const filecoinRobustAddress = 'filecoin_robust_address' in token ? token.filecoin_robust_address : undefined;
  const labelTags = getTokenLabelTags(token);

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
    <ListItemMobile rowGap={ 2 }>
      <Grid
        width="100%"
        gridTemplateColumns="minmax(0, 1fr)"
      >
        <GridItem display="flex">
          { /* WCAG 2.5.8: the social icons sat flush against the name link, so
            * neither cleared the 24px spacing exception. This is the wrapper
            * TokensTableItem already uses; minW 0 is load-bearing for the
            * name's tail truncation at 390px. */ }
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
          <Flex ml={ 3 } flexShrink={ 0 } columnGap={ 1 }>
            <Tag loading={ isLoading }>{ getTokenTypeName(type) }</Tag>
            { bridgedChainTag && <Tag loading={ isLoading }>{ bridgedChainTag }</Tag> }
          </Flex>
          <Skeleton loading={ isLoading } textStyle="sm" ml="auto" color="text.secondary" minW="24px" textAlign="right">
            <span>{ getItemIndex(index, page) }</span>
          </Skeleton>
        </GridItem>
      </Grid>
      <Flex justifyContent="space-between" alignItems="center" width="150px" ml={ 7 }>
        <AddressEntity
          address={{ hash: addressHash, filecoin: { robust: filecoinRobustAddress } }}
          isLoading={ isLoading }
          truncation="constant"
          noIcon
        />
        { canAddToWallet && <AddressAddToWallet token={ token } chain={ chainInfo } isLoading={ isLoading }/> }
      </Flex>
      { labelTags.length > 0 && (
        <HStack gap={ 2 } alignItems="flex-start">
          <Skeleton loading={ isLoading } textStyle="sm" fontWeight={ 500 }>Label</Skeleton>
          <Flex gap={ 1 } flexWrap="wrap">
            { labelTags.map((tag) => (
              <EntityTag
                key={ tag.slug }
                data={ tag }
                addressHash={ addressHash }
                isLoading={ isLoading }
              />
            )) }
          </Flex>
        </HStack>
      ) }
      { exchangeRate && (
        <HStack gap={ 3 }>
          <Skeleton loading={ isLoading } textStyle="sm" fontWeight={ 500 }>Price</Skeleton>
          <SimpleValue
            value={ BigNumber(exchangeRate) }
            loading={ isLoading }
            accuracy={ 4 }
            prefix="$"
            textStyle="sm"
            color="text.secondary"
          />
        </HStack>
      ) }
      { marketCap && (
        <HStack gap={ 3 }>
          <Skeleton loading={ isLoading } textStyle="sm" fontWeight={ 500 }>Market cap</Skeleton>
          <SimpleValue
            value={ BigNumber(marketCap) }
            loading={ isLoading }
            prefix="$"
            accuracy={ DEFAULT_ACCURACY_USD }
            textStyle="sm"
            color="text.secondary"
          />
        </HStack>
      ) }
      <HStack gap={ 3 }>
        <Skeleton loading={ isLoading } textStyle="sm" fontWeight={ 500 }>Holders</Skeleton>
        <Skeleton loading={ isLoading } textStyle="sm" color="text.secondary"><span>{ Number(holdersCount).toLocaleString() }</span></Skeleton>
      </HStack>
    </ListItemMobile>
  );
};

export default TokensListItem;
