// @vitest-environment jsdom

import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import React from 'react';

import type config from 'configs/app';
import multichainConfig from 'configs/multichain';
import { useMultichainContext } from 'lib/contexts/multichain';
import useAddChain from 'lib/web3/useAddChain';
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

const { request, success, error, web3Wallet, chainWallet, rewardsChain } = vi.hoisted(() => ({
  request: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  web3Wallet: { isEnabled: true, wallets: [ 'metamask' ], addToken: { isDisabled: false } },
  chainWallet: { isEnabled: true, wallets: [ 'metamask' ], addToken: { isDisabled: false } },
  rewardsChain: vi.fn(),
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
      chains: [ '100', '101' ].map((id) => ({
        id,
        name: `Chain ${ id }`,
        app_config: { ...app, chain: { ...app.chain, id }, features: { ...app.features, web3Wallet: chainWallet } },
      })),
    }),
  };
});
vi.mock('lib/web3/useProvider', () => ({
  'default': () => ({ data: { wallet: 'metamask', provider: { request } } }),
}));
vi.mock('lib/hooks/useRewardsActivity', () => ({
  'default': () => {
    rewardsChain(useMultichainContext()?.chain.id);
    return { trackUsage: vi.fn() };
  },
}));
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
const getChainValues = (id?: string) => id ? { [id]: '1' } : undefined;
const getToken = (id?: string) => id ?
  { ...token, chain_infos: { [id]: { holders_count: '1', total_supply: '1', is_verified: true, contract_name: 'Token' } } } :
  token;

// Every request is logged with the network that is active when it arrives. The answer comes later.
function setupWallet() {
  let active = '0x1';
  const log: Array<string> = [];
  request.mockImplementation(async({ method, params }: { method: string; params: Array<{ chainId: string }> }) => {
    log.push(`${ method } on ${ active }`);
    await new Promise((resolve) => setTimeout(resolve, 0));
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
  chainWallet.addToken.isDisabled = false;
});
afterEach(cleanup);

describe('token rows', () => {
  const rows = [
    { name: 'ERC20TokensTableItem', getRow: (chainId?: string) => (
      <ERC20TokensTableItem token={ token } value="1" isLoading={ false } chain_values={ getChainValues(chainId) }/>
    ) },
    { name: 'ERC20TokensListItem', getRow: (chainId?: string) => (
      <ERC20TokensListItem token={ token } value="1" isLoading={ false } chain_values={ getChainValues(chainId) }/>
    ) },
    { name: 'TokensTableItem', getRow: (chainId?: string) => (
      <TokensTableItem token={ getToken(chainId) } index={ 0 } page={ 1 }/>
    ) },
    { name: 'TokensListItem', getRow: (chainId?: string) => (
      <TokensListItem token={ getToken(chainId) } index={ 0 } page={ 1 }/>
    ) },
  ];

  it.each(rows)('$name requests the token on the chain of the row', async({ getRow }) => {
    const log = setupWallet();
    renderUi(getRow('101'));
    fireEvent.click(screen.getByLabelText(LABEL));
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(log).toEqual([ 'wallet_switchEthereumChain on 0x1', `wallet_watchAsset on ${ ROW_CHAIN }` ]);
  });

  it.each(rows)('$name hides the control when the chain of the row is not in the config', ({ getRow }) => {
    renderUi(getRow('999'));
    expect(screen.queryByLabelText(LABEL)).toBeNull();
  });

  it.each(rows)('$name hides the control when its chain turns it off', ({ getRow }) => {
    chainWallet.addToken.isDisabled = true;
    renderUi(getRow('101'));
    expect(screen.queryByLabelText(LABEL)).toBeNull();
  });

  it.each(rows)('$name keeps the rewards on the chain of the page', ({ getRow }) => {
    renderUi(getRow('101'));
    expect(rewardsChain).toHaveBeenCalled();
    expect(rewardsChain).not.toHaveBeenCalledWith('101');
  });

  it.each(rows)('$name uses the default chain on a single-chain explorer', async({ getRow }) => {
    const log = setupWallet();
    renderUi(getRow());
    fireEvent.click(screen.getByLabelText(LABEL));
    await waitFor(() => expect(success).toHaveBeenCalledTimes(1));
    expect(log).toEqual([ 'wallet_switchEthereumChain on 0x1', `wallet_watchAsset on ${ DEFAULT_CHAIN }` ]);
  });
});

describe('adding a missing network', () => {
  const AddChain = ({ chainId }: { chainId?: string }) => (
    <button onClick={ useAddChain(multichainConfig()?.chains.find(({ id }) => id === chainId)) }>Add</button>
  );

  it.each([ [ '101', ROW_CHAIN ], [ undefined, DEFAULT_CHAIN ] ])('with the chain %s asks for the network %s', async(chainId, expected) => {
    setupWallet();
    renderUi(<AddChain chainId={ chainId }/>);
    fireEvent.click(screen.getByText('Add'));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(request.mock.calls[0][0]).toMatchObject({ method: 'wallet_addEthereumChain', params: [ { chainId: expected } ] });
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
