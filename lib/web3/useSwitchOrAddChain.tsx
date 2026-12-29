import { get } from 'es-toolkit/compat';
import React from 'react';

import getErrorObj from 'lib/errors/getErrorObj';

import useAddChain from './useAddChain';
import useProvider from './useProvider';
import useSwitchChain from './useSwitchChain';

export default function useSwitchOrAddChain() {
  const { data: { wallet, provider } = {} } = useProvider();
  const addChain = useAddChain();
  const switchChain = useSwitchChain();

  return React.useCallback(async() => {
    if (!wallet || !provider) {
      return;
    }

    try {
      return await switchChain();
    } catch (error) {
      const errorObj = getErrorObj(error);
      const code = get(errorObj, 'code');
      const originalErrorCode = get(errorObj, 'data.originalError.code');

      // A user refusal takes precedence over a conflicting missing-chain error.
      if (code === 4001 || originalErrorCode === 4001) {
        throw error;
      }

      // Adding a missing chain does not guarantee that the wallet selected it.
      if (code === 4902 || originalErrorCode === 4902) {
        await addChain();
        return switchChain();
      }

      throw error;
    }
  }, [ addChain, provider, wallet, switchChain ]);
}
