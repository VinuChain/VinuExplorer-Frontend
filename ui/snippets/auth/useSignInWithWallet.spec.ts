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

describe.each([ false, true ])('wallet account profiles (linking: %s)', (isAuth) => {
  afterEach(() => {
    cleanup();
    apiFetch.mockReset();
  });

  const signIn = async(profile: unknown) => {
    apiFetch.mockResolvedValueOnce({ siwe_message: 'test message' }).mockResolvedValueOnce(profile);
    const onSuccess = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() => useSignInWithWallet({
      isAuth,
      onSuccess,
      onError,
      fetchProtectedResource: (fetcher) => fetcher(),
    }));

    act(() => result.current.start());
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(apiFetch).toHaveBeenLastCalledWith(isAuth ? 'general:auth_link_address' : 'general:auth_siwe_verify', expect.anything());
    return { onSuccess, onError };
  };

  it.each([
    { kind: 'omitted', fields: {} },
    { kind: 'null', fields: { email: null } },
    { kind: 'string', fields: { email: 'person@example.com' } },
  ])('accepts a matching nameless wallet when email is $kind', async({ fields }) => {
    const profile = { address_hash: '0x00000000000000000000000000000000000000AB', ...fields };
    const { onSuccess, onError } = await signIn(profile);
    expect(onError).not.toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ address }));
    expect(onSuccess.mock.calls[0][0].profile).toStrictEqual(profile);
  });

  it.each([
    { reason: 'different wallet', profile: { address_hash: '0x0000000000000000000000000000000000000002', email: null } },
    { reason: 'numeric email', profile: { address_hash: address, email: 42 } },
    { reason: 'object email', profile: { address_hash: address, email: {} } },
  ])('rejects a nameless profile with $reason', async({ profile }) => {
    const { onSuccess, onError } = await signIn(profile);
    expect(onError).toHaveBeenCalledOnce();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
