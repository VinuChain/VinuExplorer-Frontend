// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from 'vitest/lib';

import useSignInWithWallet from './useSignInWithWallet';

const { apiFetch, address } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  address: '0x00000000000000000000000000000000000000ab',
}));

vi.mock('configs/app', () => ({ 'default': { chain: { id: '1' }, features: { blockchainInteraction: { isEnabled: true } } } }));
vi.mock('lib/api/useApiFetch', () => ({ 'default': () => apiFetch }));
vi.mock('lib/web3/useWallet', () => ({ 'default': () => ({ address }) }));
vi.mock('wagmi', () => ({
  useSignMessage: () => ({ signMessageAsync: async() => 'test-signature' }),
  useSwitchChain: () => ({ switchChainAsync: async() => undefined }),
}));
vi.mock('toolkit/chakra/toaster', () => ({ toaster: { error: vi.fn() } }));

describe('wallet account profiles', () => {
  afterEach(() => {
    cleanup();
    apiFetch.mockReset();
  });

  it.each([ false, true ])('accepts a matching wallet without a display name (linking: %s)', async(isAuth) => {
    const profile = { address_hash: '0x00000000000000000000000000000000000000AB', email: null };
    apiFetch.mockResolvedValueOnce({ siwe_message: 'test message' }).mockResolvedValueOnce(profile);
    const onSuccess = vi.fn();
    const { result } = renderHook(() => useSignInWithWallet({
      isAuth,
      onSuccess,
      fetchProtectedResource: (fetcher) => fetcher(),
    }));

    act(() => result.current.start());
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(apiFetch).toHaveBeenLastCalledWith(isAuth ? 'general:auth_link_address' : 'general:auth_siwe_verify', expect.anything());
    expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ address, profile }));
  });

  it('does not accept a different wallet as a nameless profile', async() => {
    const onSuccess = vi.fn();
    const onError = vi.fn();
    apiFetch.mockResolvedValueOnce({ siwe_message: 'test message' }).mockResolvedValueOnce({
      address_hash: '0x0000000000000000000000000000000000000002',
      email: null,
    });
    const { result } = renderHook(() => useSignInWithWallet({
      onSuccess,
      onError,
      fetchProtectedResource: (fetcher) => fetcher(),
    }));

    act(() => result.current.start());
    await waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
