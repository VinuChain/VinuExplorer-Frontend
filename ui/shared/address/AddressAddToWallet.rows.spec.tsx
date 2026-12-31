// @vitest-environment jsdom

import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import React from 'react';

import type config from 'configs/app';
import { tokenInfoERC20a } from 'mocks/tokens/tokenInfo';
import ERC20TokensListItem from 'ui/address/tokens/ERC20TokensListItem';
import ERC20TokensTableItem from 'ui/address/tokens/ERC20TokensTableItem';
import TokensListItem from 'ui/tokens/TokensListItem';
import TokensTableItem from 'ui/tokens/TokensTableItem';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from 'vitest/lib';

import AddressAddToWallet from './AddressAddToWallet';

const LABEL = 'Add token to wallet';
const DEFAULT_CHAIN = '0x64';
const ROW_CHAIN = '0x65';

const { request, success, error, web3Wallet } = vi.hoisted(() => ({
  request: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  web3Wallet: { isEnabled: true, wallets: [ 'metamask' ], addToken: { isDisabled: false } },
}));

vi.mock('configs/app', async(importOriginal) => {
  const { 'default': original } = await importOriginal<{ 'default': typeof config }>();
  return {
    'default': {
      ...original,
      chain: { ...original.chain, id: '100', name: 'Default chain' },
      features: { ...original.features, web3Wallet },
    },
  };
});
vi.mock('configs/multichain', async() => {
  const { 'default': app } = await import('configs/app');
  return {
    'default': () => ({
      chains: [ '100', '101' ].map((id) => ({ id, name: `Chain ${ id }`, app_config: { ...app, chain: { ...app.chain, id } } })),
    }),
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
vi.mock('toolkit/chakra/skeleton', () => ({
  [String('Skeleton')]: ({ children }: { children?: React.ReactNode }) => <div data-testid="skeleton">{ children }</div>,
}));
vi.mock('toolkit/chakra/table', () => ({
  [String('TableRow')]: ({ children }: { children: React.ReactNode }) => <div>{ children }</div>,
  [String('TableCell')]: ({ children }: { children: React.ReactNode }) => <div>{ children }</div>,
}));
vi.mock('toolkit/chakra/icon-button', () => ({
  [String('IconButton')]: ({ children, onClick, 'aria-label': label }: React.ComponentProps<'button'>) => (
    <button onClick={ onClick } aria-label={ label }>{ children }</button>
  ),
}));
vi.mock('ui/shared/IconSvg', () => ({ 'default': () => null }));
vi.mock('ui/shared/entities/address/AddressEntity', () => ({ 'default': () => null }));
vi.mock('ui/shared/entities/token/TokenEntity', () => ({ 'default': () => null }));
vi.mock('ui/shared/value/SimpleValue', () => ({ 'default': () => null }));
vi.mock('ui/token/TokenSocialLinks', () => ({ 'default': () => null }));
vi.mock('ui/shared/ListItemMobile/ListItemMobile', () => ({
  'default': ({ children }: { children: React.ReactNode }) => <div>{ children }</div>,
}));

const token = { ...tokenInfoERC20a, decimals: '18' };
const chainValues = { '101': '1' };
const chainInfos = { '101': { holders_count: '1', total_supply: '1', is_verified: true, contract_name: 'Token' } };

// Every request is logged with the network that is active when it arrives.
function setupWallet() {
  let active = '0x1';
  const log: Array<string> = [];
  request.mockImplementation(async({ method, params }: { method: string; params: Array<{ chainId: string }> }) => {
    log.push(`${ method } on ${ active }`);
    if (method === 'wallet_switchEthereumChain') {
      active = params[0].chainId;
      return null;
    }
    return true;
  });
  return log;
}

const renderUi = (ui: React.ReactNode) => render(<ChakraProvider value={ defaultSystem }>{ ui }</ChakraProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  web3Wallet.addToken.isDisabled = false;
});
afterEach(cleanup);

describe('token rows', () => {
  const rows = [
    { name: 'ERC20TokensTableItem', getRow: (isMultichain: boolean) => (
      <ERC20TokensTableItem token={ token } value="1" isLoading={ false } chain_values={ isMultichain ? chainValues : undefined }/>
    ) },
    { name: 'ERC20TokensListItem', getRow: (isMultichain: boolean) => (
      <ERC20TokensListItem token={ token } value="1" isLoading={ false } chain_values={ isMultichain ? chainValues : undefined }/>
    ) },
    { name: 'TokensTableItem', getRow: (isMultichain: boolean) => (
      <TokensTableItem token={ isMultichain ? { ...token, chain_infos: chainInfos } : token } index={ 0 } page={ 1 }/>
    ) },
    { name: 'TokensListItem', getRow: (isMultichain: boolean) => (
      <TokensListItem token={ isMultichain ? { ...token, chain_infos: chainInfos } : token } index={ 0 } page={ 1 }/>
    ) },
  ];

  it.each(rows)('$name requests the token on the chain of the row', async({ getRow }) => {
    const log = setupWallet();
    renderUi(getRow(true));
    fireEvent.click(screen.getByLabelText(LABEL));
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(log).toEqual([ 'wallet_switchEthereumChain on 0x1', `wallet_watchAsset on ${ ROW_CHAIN }` ]);
  });

  it.each(rows)('$name uses the default chain on a single-chain explorer', async({ getRow }) => {
    const log = setupWallet();
    renderUi(getRow(false));
    fireEvent.click(screen.getByLabelText(LABEL));
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(log).toEqual([ 'wallet_switchEthereumChain on 0x1', `wallet_watchAsset on ${ DEFAULT_CHAIN }` ]);
  });
});

describe('the setting that hides the control', () => {
  it.each([ 'icon', 'button' ] as const)('hides the %s, also while loading', (variant) => {
    web3Wallet.addToken.isDisabled = true;
    renderUi(
      <>
        <AddressAddToWallet token={ token } variant={ variant }/>
        <AddressAddToWallet token={ token } variant={ variant } isLoading/>
      </>,
    );
    expect(screen.queryByLabelText(LABEL)).toBeNull();
    expect(screen.queryByTestId('skeleton')).toBeNull();
  });

  it.each([ 'icon', 'button' ] as const)('shows the %s when it is not set', (variant) => {
    renderUi(<AddressAddToWallet token={ token } variant={ variant }/>);
    expect(screen.getByLabelText(LABEL)).toBeTruthy();
  });
});

describe('the message after the wallet accepts the request', () => {
  it('says only that the request was sent', async() => {
    setupWallet();
    renderUi(<AddressAddToWallet token={ token }/>);
    fireEvent.click(screen.getByLabelText(LABEL));
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(success).toHaveBeenCalledWith({ title: 'Request sent', description: 'The token request was sent to your wallet' });
  });
});
