import { useQuery } from '@tanstack/react-query';

import type { ClusterChainConfig } from 'types/multichain';

import { getFeaturePayload } from 'configs/app/features/types';

import config from 'configs/app';
import { useMultichainContext } from 'lib/contexts/multichain';

import detectWallet from './detectWallet';
import useDetectWalletEip6963 from './useDetectWalletEip6963';

let metamaskInjection: Promise<void> | undefined;

// workaround for MetaMask in Firefox
// Firefox blocks MetaMask injection script because of our CSP for 'script-src'
// so we have to inject it manually while the issue is not fixed
// https://github.com/MetaMask/metamask-extension/issues/3133#issuecomment-1025641185
async function initializeMetamask() {
  const { WindowPostMessageStream } = (await import('@metamask/post-message-stream'));
  const { initializeProvider } = (await import('@metamask/providers'));

  // a wallet may have added its own provider while the packages were loading
  if ('ethereum' in window && window.ethereum) {
    return;
  }

  const metamaskStream = new WindowPostMessageStream({
    name: 'metamask-inpage',
    target: 'metamask-contentscript',
  });

  // this will initialize the provider and set it as window.ethereum
  try {
    initializeProvider({
      connectionStream: metamaskStream as never,
      shouldShimWeb3: true,
    });
  } catch (error) {
    // otherwise, the failed stream keeps listening next to the one of the next attempt
    metamaskStream.destroy();
    throw error;
  }
}

// Lookups that run at the same time share one injection,
// because the extension may not answer a second stream
function injectMetamask() {
  metamaskInjection ??= initializeMetamask().finally(() => {
    metamaskInjection = undefined;
  });
  return metamaskInjection;
}

// By default, the chain of the page is used
export default function useProvider(chain?: ClusterChainConfig) {
  const multichainContext = useMultichainContext();
  const feature = ((chain ?? multichainContext?.chain)?.app_config ?? config).features.web3Wallet;
  const wallets = getFeaturePayload(feature)?.wallets;

  const { detect: detectWalletEip6963 } = useDetectWalletEip6963();

  return useQuery({
    // chains of a multichain explorer may support different wallets
    queryKey: [ 'web3-wallet', wallets ],
    queryFn: async() => {
      if (!feature.isEnabled || !wallets) {
        return;
      }

      if (!('ethereum' in window && window.ethereum)) {
        if (wallets.includes('metamask') && window.navigator.userAgent.includes('Firefox')) {
          await injectMetamask();
        } else {
          return;
        }
      }

      // have to check again in case provider was not set as window.ethereum in the previous step for MM in FF
      // and also it makes typescript happy
      if (!('ethereum' in window && window.ethereum)) {
        return;
      }

      for (const wallet of wallets) {
        const detectedWalletEip6963 = await detectWalletEip6963(wallet);

        if (detectedWalletEip6963) {
          return detectedWalletEip6963;
        }

        const detectedWallet = detectWallet(wallet);

        if (detectedWallet) {
          return detectedWallet;
        }
      }
    },
    enabled: Boolean(feature.isEnabled || !wallets),
    refetchOnMount: false,
    staleTime: Infinity,
  });
}
