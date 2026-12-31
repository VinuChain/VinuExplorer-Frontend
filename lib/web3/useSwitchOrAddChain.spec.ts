// @vitest-environment jsdom

import { MultichainProvider } from 'lib/contexts/multichain';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from 'vitest/lib';

import useSwitchOrAddChain from './useSwitchOrAddChain';

const { request, useProvider, network } = vi.hoisted(() => ({
  request: vi.fn(),
  useProvider: vi.fn(),
  network: (id: string) => ({
    chain: {
      id,
      name: 'Fixture',
      currency: { symbol: 'F', name: 'Fixture', decimals: 18 },
      rpcUrls: [ 'https://rpc.invalid' ],
    },
    app: { baseUrl: 'https://explorer.invalid' },
  }),
}));

vi.mock('./useProvider', () => ({ 'default': useProvider }));
vi.mock('lib/hooks/useRewardsActivity', () => ({ 'default': () => ({ trackUsage: vi.fn() }) }));
vi.mock('configs/app', () => ({ 'default': network('100') }));
vi.mock('configs/multichain', () => ({
  'default': () => ({ chains: [ { id: '101', app_config: network('101') } ] }),
}));
vi.mock('next/router', () => ({ useRouter: () => ({ pathname: '/', query: { chain_id: '101' } }) }));

const missing = { code: 4902 };
const declined = { code: 4001 };

describe.each([
  { network: 'default', chainId: '0x64', wrapper: undefined },
  { network: 'multichain', chainId: '0x65', wrapper: MultichainProvider },
])('useSwitchOrAddChain on the $network network', ({ chainId, wrapper }) => {
  const switchRequest = { method: 'wallet_switchEthereumChain', params: [ { chainId } ] };
  const addRequest = { method: 'wallet_addEthereumChain', params: [ expect.objectContaining({ chainId }) ] };

  beforeEach(() => {
    request.mockReset();
    useProvider.mockReturnValue({ data: { wallet: 'metamask', provider: { request } } });
  });
  afterEach(cleanup);

  it.each([
    { data: undefined },
    { data: { wallet: 'metamask', provider: undefined } },
    { data: { wallet: undefined, provider: { request } } },
  ])('sends nothing when the wallet is unavailable %#', async(value) => {
    useProvider.mockReturnValue(value);
    const { result } = renderHook(useSwitchOrAddChain, { wrapper });
    await expect(result.current()).resolves.toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  });

  it('only switches when the network is already available', async() => {
    request.mockResolvedValueOnce(null);
    const { result } = renderHook(useSwitchOrAddChain, { wrapper });
    expect(request).not.toHaveBeenCalled();
    await expect(result.current()).resolves.toBeNull();
    expect(request.mock.calls).toEqual([ [ switchRequest ] ]);
  });

  it.each([
    { failure: missing },
    { failure: { code: -32603, data: { originalError: missing } } },
  ])('selects the network after a missing-chain rejection $failure', async({ failure }) => {
    request.mockRejectedValueOnce(failure).mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    const { result } = renderHook(useSwitchOrAddChain, { wrapper });
    await expect(result.current()).resolves.toBeNull();
    expect(request.mock.calls).toEqual([ [ switchRequest ], [ addRequest ], [ switchRequest ] ]);
  });

  it('selects the network after a synchronous missing-chain error', async() => {
    request.mockImplementationOnce(() => {
      throw missing;
    }).mockResolvedValue(null);
    const { result } = renderHook(useSwitchOrAddChain, { wrapper });
    await expect(result.current()).resolves.toBeNull();
    expect(request.mock.calls).toEqual([ [ switchRequest ], [ addRequest ], [ switchRequest ] ]);
  });

  it.each([
    { failure: declined },
    { failure: { code: 4001, data: { originalError: missing } } },
    { failure: { code: 4902, data: { originalError: declined } } },
    { failure: { code: 4200 } },
  ])('stops on refusal or unsupported request $failure', async({ failure }) => {
    request.mockRejectedValueOnce(failure);
    const { result } = renderHook(useSwitchOrAddChain, { wrapper });
    await expect(result.current()).rejects.toBe(failure);
    expect(request.mock.calls).toEqual([ [ switchRequest ] ]);
  });

  it('stops when the user declines the add request', async() => {
    request.mockRejectedValueOnce(missing).mockRejectedValueOnce(declined);
    const { result } = renderHook(useSwitchOrAddChain, { wrapper });
    await expect(result.current()).rejects.toBe(declined);
    expect(request.mock.calls).toEqual([ [ switchRequest ], [ addRequest ] ]);
  });

  it.each([ { code: 4902 }, { code: 4001 } ])('propagates the final switch error $code without retrying', async({ code }) => {
    const failure = { code };
    request.mockRejectedValueOnce(missing).mockResolvedValueOnce(null).mockRejectedValueOnce(failure);
    const { result } = renderHook(useSwitchOrAddChain, { wrapper });
    await expect(result.current()).rejects.toBe(failure);
    expect(request.mock.calls).toEqual([ [ switchRequest ], [ addRequest ], [ switchRequest ] ]);
  });
});
