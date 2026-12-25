import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import React from 'react';

import type { SocketMessage } from 'lib/socket/types';
import type { AddressCoinBalanceHistoryResponse } from 'types/api/address';
import type { TokenInfo } from 'types/api/token';

import useApiQuery, { getResourceKey } from 'lib/api/useApiQuery';
import { useMultichainContext } from 'lib/contexts/multichain';
import useIsMounted from 'lib/hooks/useIsMounted';
import getQueryParamString from 'lib/router/getQueryParamString';
import useSocketChannel from 'lib/socket/useSocketChannel';
import useSocketMessage from 'lib/socket/useSocketMessage';
import { ADDRESS_COIN_BALANCE } from 'stubs/address';
import { generateListStub } from 'stubs/utils';
import useQueryWithPages from 'ui/shared/pagination/useQueryWithPages';
import SocketAlert from 'ui/shared/SocketAlert';

import AddressCoinBalanceChart from './coinBalance/AddressCoinBalanceChart';
import AddressCoinBalanceFilter, {
  ALL_ASSETS_FILTER,
  NATIVE_ASSET_FILTER,
  getCoinBalanceFilterValue,
  getUniqueBalanceTokens,
  type AddressCoinBalanceFilterValue,
} from './coinBalance/AddressCoinBalanceFilter';
import AddressCoinBalanceHistory from './coinBalance/AddressCoinBalanceHistory';

type Props = {
  shouldRender?: boolean;
  isQueryEnabled?: boolean;
  nativeExchangeRate?: string | null;
};

const AddressCoinBalance = ({ shouldRender = true, isQueryEnabled = true, nativeExchangeRate }: Props) => {
  const [ socketAlert, setSocketAlert ] = React.useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();
  // useApiQuery keys include the chain id, so a cache write without it silently does nothing on a multichain page.
  const chainId = useMultichainContext()?.chain?.id;
  const isMounted = useIsMounted();

  const scrollRef = React.useRef<HTMLDivElement>(null);

  const addressHash = getQueryParamString(router.query.hash);
  const tokenFilter = getCoinBalanceFilterValue(getQueryParamString(router.query.token_contract_address_hash));
  const filters = React.useMemo(
    () => tokenFilter === ALL_ASSETS_FILTER ? undefined : { token_contract_address_hash: tokenFilter },
    [ tokenFilter ],
  );
  const coinBalanceQuery = useQueryWithPages({
    resourceName: 'general:address_coin_balance',
    pathParams: { hash: addressHash },
    filters,
    scrollRef,
    options: {
      enabled: isQueryEnabled,
      placeholderData: generateListStub<'general:address_coin_balance'>(
        ADDRESS_COIN_BALANCE,
        50,
        {
          next_page_params: {
            block_number: 8009880,
            items_count: 50,
          },
        },
      ),
    },
  });
  const tokenBalancesQuery = useApiQuery('general:address_token_balances', {
    pathParams: { hash: addressHash },
    queryOptions: {
      enabled: isQueryEnabled,
      placeholderData: [],
    },
  });
  const { onFilterChange } = coinBalanceQuery;

  const isTokenFilter = tokenFilter !== ALL_ASSETS_FILTER && tokenFilter !== NATIVE_ASSET_FILTER;
  const isSelectedToken = (token: TokenInfo | null | undefined) => token?.address_hash.toLowerCase() === tokenFilter.toLowerCase();
  const heldTokens = React.useMemo(() => getUniqueBalanceTokens(tokenBalancesQuery.data), [ tokenBalancesQuery.data ]);
  const heldToken = heldTokens.find(isSelectedToken);
  // The address may no longer hold the token in the URL.
  const pastTokenQuery = useApiQuery('general:token', {
    pathParams: { hash: tokenFilter },
    queryOptions: {
      enabled: isQueryEnabled && isTokenFilter && !tokenBalancesQuery.isPlaceholderData && !heldToken,
    },
  });
  const pastToken = isTokenFilter && !heldToken ? pastTokenQuery.data : undefined;
  const selectedToken = heldToken ?? pastToken;
  const isTokenMissing = isTokenFilter && !selectedToken;
  const tokens = React.useMemo(() => pastToken ? [ ...heldTokens, pastToken ] : heldTokens, [ heldTokens, pastToken ]);

  const handleTokenFilterChange = React.useCallback((nextValue: AddressCoinBalanceFilterValue) => {
    onFilterChange(nextValue === ALL_ASSETS_FILTER ? {} : { token_contract_address_hash: nextValue });
  }, [ onFilterChange ]);

  const handleSocketError = React.useCallback(() => {
    setSocketAlert(true);
  }, []);

  const handleNewSocketMessage: SocketMessage.AddressCoinBalance['handler'] = React.useCallback((payload) => {
    setSocketAlert(false);

    if (isTokenFilter) {
      return;
    }

    queryClient.setQueryData(
      getResourceKey('general:address_coin_balance', {
        pathParams: { hash: addressHash },
        queryParams: filters,
        chainId,
      }),
      (prevData: AddressCoinBalanceHistoryResponse | undefined) => {
        if (!prevData) {
          return;
        }

        return {
          ...prevData,
          items: [
            payload.coin_balance,
            ...prevData.items,
          ],
        };
      });

    // The chart has its own cache entry. Both filters that reach this point show the chart on the native filter.
    queryClient.invalidateQueries({
      queryKey: getResourceKey('general:address_coin_balance_chart', {
        pathParams: { hash: addressHash },
        queryParams: { token_contract_address_hash: NATIVE_ASSET_FILTER },
        chainId,
      }),
    });
  }, [ addressHash, chainId, filters, isTokenFilter, queryClient ]);

  const channel = useSocketChannel({
    topic: `addresses:${ addressHash.toLowerCase() }`,
    onSocketClose: handleSocketError,
    onSocketError: handleSocketError,
    isDisabled: !addressHash || coinBalanceQuery.isPlaceholderData || coinBalanceQuery.pagination.page !== 1,
  });
  useSocketMessage({
    channel,
    event: 'coin_balance',
    handler: handleNewSocketMessage,
  });

  if (!isMounted || !shouldRender) {
    return null;
  }

  return (
    <>
      { socketAlert && <SocketAlert mb={ 6 }/> }
      <AddressCoinBalanceFilter
        value={ selectedToken?.address_hash ?? tokenFilter }
        tokens={ tokens }
        isLoading={ tokenBalancesQuery.isPlaceholderData }
        onChange={ handleTokenFilterChange }
      />
      <AddressCoinBalanceChart
        addressHash={ addressHash }
        tokenFilter={ tokenFilter === ALL_ASSETS_FILTER ? NATIVE_ASSET_FILTER : tokenFilter }
        token={ selectedToken }
        isTokenPending={ isTokenMissing && !pastTokenQuery.isError }
        isTokenError={ isTokenMissing && pastTokenQuery.isError }
        isQueryEnabled={ isQueryEnabled }
      />
      <div ref={ scrollRef }></div>
      <AddressCoinBalanceHistory query={ coinBalanceQuery } nativeExchangeRate={ nativeExchangeRate }/>
    </>
  );
};

export default React.memo(AddressCoinBalance);
