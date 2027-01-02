// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

import type { ClusterChainConfig } from 'types/multichain';

import { MultichainContext } from 'lib/contexts/multichain';
import { chainDataA } from 'mocks/multichain/opSuperchain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from 'vitest/lib';

import useProvider from './useProvider';

const { initializeProvider, destroyStream } = vi.hoisted(() => ({ initializeProvider: vi.fn(), destroyStream: vi.fn() }));

vi.mock('@metamask/post-message-stream', () => ({
  [String('WindowPostMessageStream')]: class {
    destroy = destroyStream;
  },
}));
vi.mock('@metamask/providers', () => ({ initializeProvider }));
vi.mock('./detectWallet', () => ({ 'default': (wallet: string) => ({ wallet, provider: {} }) }));
vi.mock('./useDetectWalletEip6963', () => ({ 'default': () => ({ detect: () => Promise.resolve(undefined) }) }));

const getChain = (id: string, web3Wallet: object) => ({ id, app_config: { features: { web3Wallet } } }) as unknown as ClusterChainConfig;

const withoutWallets = getChain('1', { isEnabled: false });
const withMetamask = getChain('2', { isEnabled: true, wallets: [ 'metamask' ] });
const withRabby = getChain('3', { isEnabled: true, wallets: [ 'rabby' ] });
const withMetamaskAndRabby = getChain('4', { isEnabled: true, wallets: [ 'metamask', 'rabby' ] });

const Wallet = ({ chain }: { chain?: ClusterChainConfig }) => <span>{ useProvider(chain).data?.wallet }</span>;

const renderChains = (chains: Array<ClusterChainConfig>, chainOfRow?: ClusterChainConfig) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={ client }>
      { chains.map((chain) => (
        <MultichainContext.Provider key={ chain.id } value={{ chain }}><Wallet chain={ chainOfRow }/></MultichainContext.Provider>
      )) }
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  vi.stubGlobal('ethereum', {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('finds the wallet of a chain when another chain on the page has wallets turned off', async() => {
  renderChains([ withoutWallets, withMetamask ]);
  expect(await screen.findByText('metamask')).toBeTruthy();
});

it('works with the chains used in the browser tests', async() => {
  renderChains([ chainDataA ]);
  expect(await screen.findByText('metamask')).toBeTruthy();
});

it('finds the wallet that each chain supports', async() => {
  renderChains([ withMetamask, withRabby ]);
  expect(await screen.findByText('metamask')).toBeTruthy();
  expect(await screen.findByText('rabby')).toBeTruthy();
});

it('prefers the given chain to the chain of the page', async() => {
  renderChains([ withMetamask ], withRabby);
  expect(await screen.findByText('rabby')).toBeTruthy();
  expect(screen.queryByText('metamask')).toBeNull();
});

describe('MetaMask in Firefox, where the provider has to be injected', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Firefox');
    destroyStream.mockReset();
    initializeProvider.mockReset();
    initializeProvider.mockImplementation(() => vi.stubGlobal('ethereum', {}));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('injects it once for chains with different wallets', async() => {
    renderChains([ withMetamask, withMetamaskAndRabby ]);
    await waitFor(() => expect(screen.getAllByText('metamask')).toHaveLength(2));
    expect(initializeProvider).toHaveBeenCalledTimes(1);
  });

  it('does not inject it again for a chain that appears later', async() => {
    renderChains([ withMetamask ]);
    expect(await screen.findByText('metamask')).toBeTruthy();
    cleanup();
    renderChains([ withMetamaskAndRabby ]);
    expect(await screen.findByText('metamask')).toBeTruthy();
    expect(initializeProvider).toHaveBeenCalledTimes(1);
  });

  it('keeps a provider that appears while the packages are loading', async() => {
    const provider = {};
    renderChains([ withMetamask ]);
    vi.stubGlobal('ethereum', provider);
    expect(await screen.findByText('metamask')).toBeTruthy();
    expect(initializeProvider).not.toHaveBeenCalled();
    expect((window as { ethereum?: unknown }).ethereum).toBe(provider);
  });

  it('shares one failed start between lookups and then tries once more', async() => {
    initializeProvider.mockImplementationOnce(() => {
      throw new Error('Failed');
    });
    renderChains([ withMetamask, withMetamaskAndRabby ]);
    await waitFor(() => expect(destroyStream).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(initializeProvider).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('metamask')).toBeNull();
    cleanup();
    renderChains([ withMetamask, withMetamaskAndRabby ]);
    await waitFor(() => expect(screen.getAllByText('metamask')).toHaveLength(2));
    expect(initializeProvider).toHaveBeenCalledTimes(2);
  });

  it('tries again after a failure', async() => {
    initializeProvider.mockImplementationOnce(() => {
      throw new Error('Failed');
    });
    renderChains([ withMetamask ]);
    await waitFor(() => expect(initializeProvider).toHaveBeenCalledTimes(1));
    cleanup();
    renderChains([ withMetamask ]);
    expect(await screen.findByText('metamask')).toBeTruthy();
    expect(initializeProvider).toHaveBeenCalledTimes(2);
  });
});
