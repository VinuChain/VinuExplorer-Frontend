// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from 'vitest/lib';

import useApiFetch from './useApiFetch';
import { getResourceKey } from './useApiQuery';

const responseInit = {
  headers: {
    'Content-Type': 'application/json',
  },
};

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>;
  };
}

// Sends one request with a CSRF token in the cache and returns what was passed to fetch.
async function sendRequest(responseBody: unknown, ...args: Parameters<ReturnType<typeof useApiFetch>>) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(getResourceKey('general:csrf'), { token: 'csrf-token' });
  fetchMock.mockResponse(JSON.stringify(responseBody), responseInit);

  const { result } = renderHook(() => useApiFetch(), { wrapper: createWrapper(queryClient) });

  await act(async() => {
    await result.current(...args);
  });

  const [ url, init ] = fetchMock.mock.calls[0];
  return { url, credentials: init?.credentials, headers: init?.headers as Record<string, string> };
}

describe('useApiFetch()', () => {
  beforeEach(() => {
    fetchMock.resetMocks();
    document.cookie = '_explorer_key=api-token; path=/';
  });

  it('uses session credentials and csrf for public tag admin mutations without admin token auth', async() => {
    const { url, credentials, headers } = await sendRequest({ id: 42 }, 'admin:public_tag_application_update', {
      pathParams: { chainId: '1', id: '42' },
      fetchParams: {
        method: 'PUT',
        body: { submission: { name: 'Updated tag' } },
      },
    });

    expect(url).toBe('http://localhost:3000/node-api/proxy/api/v1/chains/1/metadata-submissions/tag/42');
    expect(credentials).toBe('same-origin');
    expect(headers['x-endpoint']).toBe('https://localhost:3006');
    expect(headers['x-csrf-token']).toBe('csrf-token');
    expect(headers.Authorization).toBeUndefined();
  });

  it('uses session credentials and recaptcha header for public tag submit requests', async() => {
    const { url, credentials, headers } = await sendRequest({ id: 42 }, 'admin:public_tag_application', {
      pathParams: { chainId: '1' },
      fetchParams: {
        method: 'POST',
        body: { submission: { name: 'New tag' } },
        headers: { 'recaptcha-v2-response': 'recaptcha-token' },
      },
    });

    expect(url).toBe('http://localhost:3000/node-api/proxy/api/v1/chains/1/metadata-submissions/tag');
    expect(credentials).toBe('same-origin');
    expect(headers['x-endpoint']).toBe('https://localhost:3006');
    expect(headers['x-csrf-token']).toBe('csrf-token');
    expect(headers['recaptcha-v2-response']).toBe('recaptcha-token');
    expect(headers.Authorization).toBeUndefined();
  });

  it('uses session credentials without csrf for public tag request list reads', async() => {
    const { url, credentials, headers } = await sendRequest({ items: [], next_page_params: null }, 'admin:public_tag_applications_list', {
      pathParams: { chainId: '1' },
      queryParams: { status: 'pending' },
    });

    expect(url).toBe('http://localhost:3000/node-api/proxy/api/v1/chains/1/metadata-submissions/tag?status=pending');
    expect(credentials).toBe('same-origin');
    expect(headers['x-endpoint']).toBe('https://localhost:3006');
    expect(headers['x-csrf-token']).toBeUndefined();
    expect(headers.Authorization).toBeUndefined();
  });

  it('keeps regular admin resources credentialless', async() => {
    const { credentials, headers } = await sendRequest({}, 'admin:token_info_applications_config', {
      pathParams: { chainId: '1' },
    });

    expect(credentials).toBe('omit');
    expect(headers['x-csrf-token']).toBeUndefined();
    expect(headers.Authorization).toBe('api-token');
  });
});
