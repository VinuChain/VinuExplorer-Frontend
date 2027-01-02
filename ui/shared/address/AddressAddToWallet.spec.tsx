// @vitest-environment jsdom

import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import React from 'react';

import type config from 'configs/app';
import { tokenInfoERC20a } from 'mocks/tokens/tokenInfo';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from 'vitest/lib';

import AddressAddToWallet from './AddressAddToWallet';

const TARGET = '0x64';
const OTHER = '0x1';

const { request, success, error } = vi.hoisted(() => ({ request: vi.fn(), success: vi.fn(), error: vi.fn() }));

vi.mock('configs/app', async(importOriginal) => {
  const { 'default': original } = await importOriginal<{ 'default': typeof config }>();
  return {
    'default': {
      ...original,
      chain: { ...original.chain, id: '100', name: 'Fixture', rpcUrls: [ 'https://rpc.invalid' ] },
      features: { ...original.features, web3Wallet: { isEnabled: true, wallets: [ 'metamask' ], addToken: { isDisabled: false } } },
    },
  };
});
vi.mock('lib/web3/useProvider', () => ({
  'default': () => ({ data: { wallet: 'metamask', provider: { request } } }),
}));
vi.mock('lib/hooks/useRewardsActivity', () => ({ 'default': () => ({ trackUsage: vi.fn() }) }));
vi.mock('lib/hooks/useIsMobile', () => ({ 'default': () => false }));
vi.mock('lib/mixpanel/index', () => ({ logEvent: vi.fn(), EventTypes: {} }));
vi.mock('toolkit/chakra/toaster', () => ({ toaster: { success, error } }));
vi.mock('toolkit/chakra/tooltip', () => ({
  [String('Tooltip')]: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('toolkit/chakra/skeleton', () => ({ [String('Skeleton')]: () => null }));
vi.mock('toolkit/chakra/icon-button', () => ({
  [String('IconButton')]: ({ children, onClick, 'aria-label': label }: React.ComponentProps<'button'>) => (
    <button onClick={ onClick } aria-label={ label }>{ children }</button>
  ),
}));
vi.mock('ui/shared/IconSvg', () => ({ 'default': () => null }));

const declined = { code: 4001, message: 'Declined' };
const failed = { code: -32603, message: 'Switch failed' };

interface WalletOptions {
  known: boolean;
  addError?: object;
  finalSwitchError?: object;
}

// A wallet that keeps its own network, logs a request when it arrives, answers it later,
// and does not select a network when it is added.
function setupWallet({ known, addError, finalSwitchError }: WalletOptions) {
  let active = OTHER;
  let isKnown = known;
  const log: Array<string> = [];

  request.mockImplementation(async({ method }: { method: string }) => {
    log.push(`${ method } on ${ active }`);
    await new Promise((resolve) => setTimeout(resolve, 0));

    switch (method) {
      case 'wallet_switchEthereumChain': {
        if (!isKnown) {
          throw { code: 4902, message: 'Unknown network' };
        }
        if (finalSwitchError) {
          throw finalSwitchError;
        }
        active = TARGET;
        return null;
      }
      case 'wallet_addEthereumChain': {
        if (addError) {
          throw addError;
        }
        isKnown = true;
        return null;
      }
      default:
        return true;
    }
  });

  return log;
}

function clickButton() {
  render(
    <ChakraProvider value={ defaultSystem }>
      <AddressAddToWallet token={{ ...tokenInfoERC20a, decimals: '18' }} variant="button"/>
    </ChakraProvider>,
  );
  fireEvent.click(screen.getByLabelText('Add token to wallet'));
}

describe('AddressAddToWallet network selection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('requests the token only after switching to a known network', async() => {
    const log = setupWallet({ known: true });
    clickButton();
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(log).toEqual([
      `wallet_switchEthereumChain on ${ OTHER }`,
      `wallet_watchAsset on ${ TARGET }`,
    ]);
    expect(error).not.toHaveBeenCalled();
  });

  it('adds a missing network, switches to it and only then requests the token', async() => {
    const log = setupWallet({ known: false });
    clickButton();
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(log).toEqual([
      `wallet_switchEthereumChain on ${ OTHER }`,
      `wallet_addEthereumChain on ${ OTHER }`,
      `wallet_switchEthereumChain on ${ OTHER }`,
      `wallet_watchAsset on ${ TARGET }`,
    ]);
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'the first switch is declined', options: { known: true, finalSwitchError: declined }, message: 'Declined', requests: 1 },
    { name: 'adding the network is declined', options: { known: false, addError: declined }, message: 'Declined', requests: 2 },
    { name: 'the final switch is declined', options: { known: false, finalSwitchError: declined }, message: 'Declined', requests: 3 },
    { name: 'the final switch fails', options: { known: false, finalSwitchError: failed }, message: 'Switch failed', requests: 3 },
  ])('does not request the token when $name', async({ options, message, requests }) => {
    const log = setupWallet(options);
    clickButton();
    await waitFor(() => expect(error).toHaveBeenCalledWith({ title: 'Error', description: message }));
    expect(log).toHaveLength(requests);
    expect(log.join()).not.toContain('wallet_watchAsset');
    expect(success).not.toHaveBeenCalled();
  });
});
