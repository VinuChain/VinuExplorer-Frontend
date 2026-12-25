// @vitest-environment jsdom

import { QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

import type { AddressMetadataInfo } from 'types/api/addressMetadata';

import useQueryClientConfig from 'lib/api/useQueryClientConfig';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from 'vitest/lib';

import useAddressesMetadata from './useAddressesMetadata';

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));

vi.mock('lib/api/useApiFetch', () => ({ 'default': () => apiFetch }));

vi.mock('configs/app', async(importOriginal) => {
  const { 'default': config } = await importOriginal<{ 'default': Record<string, unknown> & { features: object } }>();
  return {
    'default': { ...config, features: { ...config.features, addressMetadata: { title: 'Address metadata', isEnabled: true } } },
  };
});

const Wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(QueryClientProvider, { client: useQueryClientConfig() }, children);

const renderLookup = (addresses: Array<string>, isEnabled?: boolean) => renderHook(
  (props: { addresses: Array<string>; isEnabled?: boolean }) => useAddressesMetadata(props.addresses, props.isEnabled),
  { wrapper: Wrapper, initialProps: { addresses, isEnabled } },
);

const response = (...addresses: Array<string>): AddressMetadataInfo => ({
  addresses: Object.fromEntries(addresses.map((address) => [
    address,
    { tags: [ { name: `Label ${ address }`, slug: address, tagType: 'protocol', ordinal: 0, meta: null } ], reputation: null },
  ])),
});

describe('useAddressesMetadata', () => {
  beforeEach(() => {
    apiFetch.mockReset();
  });

  it('requests each address once and finds labels whatever the case of the hash', async() => {
    apiFetch.mockResolvedValue(response('0xAbc'));
    const { result } = renderLookup([ '0xDeF', '0xABC', '0xabc' ]);

    await waitFor(() => expect(result.current.getMetadata('0xABC')?.tags[0].name).toBe('Label 0xAbc'));
    expect(result.current.getMetadata('0xdef')).toBeUndefined();
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0][1].queryParams.addresses).toEqual([ '0xabc', '0xdef' ]);
  });

  it('does not send a request until it is enabled', async() => {
    apiFetch.mockResolvedValue(response('0xabc'));
    const { rerender } = renderLookup([ '0xabc' ], false);
    expect(apiFetch).not.toHaveBeenCalled();

    rerender({ addresses: [ '0xabc' ], isEnabled: true });
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(1));
  });

  it('keeps labels and sends no request when the same addresses are reordered', async() => {
    apiFetch.mockResolvedValue(response('0xabc', '0xdef'));
    const { result, rerender } = renderLookup([ '0xabc', '0xdef' ]);
    await waitFor(() => expect(result.current.getMetadata('0xabc')).toBeDefined());

    rerender({ addresses: [ '0xdef', '0xabc' ], isEnabled: undefined });
    expect(result.current.getMetadata('0xabc')).toBeDefined();
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the loaded labels while a longer list is requested', async() => {
    apiFetch.mockResolvedValueOnce(response('0xabc'));
    const { result, rerender } = renderLookup([ '0xabc' ]);
    await waitFor(() => expect(result.current.getMetadata('0xabc')).toBeDefined());

    let resolveNext: (value: AddressMetadataInfo) => void = () => {};
    apiFetch.mockReturnValueOnce(new Promise((resolve) => {
      resolveNext = resolve;
    }));
    rerender({ addresses: [ '0xdef', '0xabc' ], isEnabled: undefined });
    expect(result.current.getMetadata('0xabc')).toBeDefined();

    await act(async() => resolveNext(response('0xabc', '0xdef')));
    await waitFor(() => expect(result.current.getMetadata('0xdef')).toBeDefined());
  });

  it('returns no labels instead of throwing when the service is rate limited', async() => {
    apiFetch.mockRejectedValue({ status: 429, statusText: 'Too many requests' });
    const { result } = renderLookup([ '0xabc' ]);

    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(result.current.getMetadata('0xabc')).toBeUndefined();
  });
});
