import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import React from 'react';

import type { TxsSocketType } from './types';

import useGradualIncrement from 'lib/hooks/useGradualIncrement';
import getQueryParamString from 'lib/router/getQueryParamString';
import useSocketChannel from 'lib/socket/useSocketChannel';
import useSocketMessage from 'lib/socket/useSocketMessage';

// The global `transactions:new_transaction` channel only broadcasts a COUNT of
// new transactions, not their data (unlike the per-address channel), so the
// list can only announce them; they are applied by refetching the first page
// when the user asks. Keyed by the React Query resource backing each list
// (queryKey[0]).
const RESOURCE_BY_TYPE: Partial<Record<TxsSocketType, string>> = {
  txs_home: 'general:homepage_txs',
  txs_validated: 'general:txs_validated',
  txs_pending: 'general:txs_pending',
};

function getSocketParams(type: TxsSocketType, page: string) {

  switch (type) {
    case 'txs_home': {
      return { topic: 'transactions:new_transaction' as const, event: 'transaction' as const };
    }
    case 'txs_validated': {
      return !page || page === '1' ? { topic: 'transactions:new_transaction' as const, event: 'transaction' as const } : {};
    }
    case 'txs_pending': {
      return !page || page === '1' ? { topic: 'transactions:new_pending_transaction' as const, event: 'pending_transaction' as const } : {};
    }
    default:
      return {};
  }
}

function assertIsNewTxResponse(response: unknown): response is { transaction: number } {
  return typeof response === 'object' && response !== null && 'transaction' in response;
}
function assertIsNewPendingTxResponse(response: unknown): response is { pending_transaction: number } {
  return typeof response === 'object' && response !== null && 'pending_transaction' in response;
}

interface Params {
  type: TxsSocketType;
  isLoading?: boolean;
}

export default function useNewTxsSocketTypeAll({ type, isLoading }: Params) {
  const router = useRouter();
  const page = getQueryParamString(router.query.page);

  const [ num, setNum, resetNum ] = useGradualIncrement(0);
  const [ showErrorAlert, setShowErrorAlert ] = React.useState(false);

  const queryClient = useQueryClient();
  const resourceName = RESOURCE_BY_TYPE[type];
  const announced = React.useRef(0);
  const beforeRefresh = React.useRef(0);

  // A socket message can arrive before React renders the fetching state.
  // Take the count at the request boundary and consume it only on success.
  React.useEffect(() => queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || !resourceName || event.query.queryKey[0] !== resourceName || !event.query.isActive()) {
      return;
    }

    if (event.action.type === 'fetch') {
      beforeRefresh.current = announced.current;
    } else if (event.action.type === 'error') {
      beforeRefresh.current = 0;
    } else if (event.action.type === 'success' && !event.action.manual && beforeRefresh.current) {
      announced.current -= beforeRefresh.current;
      beforeRefresh.current = 0;
      resetNum(announced.current);
    }
  }), [ queryClient, resetNum, resourceName ]);

  const refetch = React.useCallback(() => {
    // Restarting an in-flight request need not dispatch a second fetch event.
    beforeRefresh.current = announced.current;
    queryClient.invalidateQueries({ queryKey: [ resourceName ] });
  }, [ queryClient, resourceName ]);

  const { topic, event } = getSocketParams(type, page);

  const handleNewTxMessage = React.useCallback((response: { transaction: number } | { pending_transaction: number } | unknown) => {
    if (assertIsNewTxResponse(response)) {
      announced.current += response.transaction;
      setNum(response.transaction);
    }
    if (assertIsNewPendingTxResponse(response)) {
      announced.current += response.pending_transaction;
      setNum(response.pending_transaction);
    }
  }, [ setNum ]);

  const handleSocketClose = React.useCallback(() => {
    setShowErrorAlert(true);
  }, []);

  const handleSocketError = React.useCallback(() => {
    setShowErrorAlert(true);
  }, []);

  const channel = useSocketChannel({
    topic,
    onSocketClose: handleSocketClose,
    onSocketError: handleSocketError,
    isDisabled: !topic || Boolean(isLoading),
  });

  useSocketMessage({
    channel,
    event,
    handler: handleNewTxMessage,
  });

  if (!topic && !event) {
    return { };
  }

  return { num, showErrorAlert, refetch };
}
