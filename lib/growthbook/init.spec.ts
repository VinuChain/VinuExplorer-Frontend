import { clearCache } from '@growthbook/growthbook-react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initGrowthBook } from './init';

vi.mock('configs/app', () => ({
  'default': {
    app: { isDev: false },
    chain: { id: '1' },
    features: { growthBook: { isEnabled: true, clientKey: 'sdk-test' } },
  },
}));

vi.mock('lib/mixpanel', () => ({ logEvent: vi.fn(), EventTypes: {} }));

// GrowthBook sends its request a few ticks after it is created
const waitForRequest = () => new Promise((resolve) => setTimeout(resolve, 100));

beforeEach(async() => {
  // the features stay in a cache of the library
  await clearCache();
  fetchMock.resetMocks();
  fetchMock.mockResponse('{"features":{}}');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('initGrowthBook()', () => {
  it('sends no request on the server', async() => {
    const growthBook = initGrowthBook('visitor');
    await waitForRequest();

    expect(fetchMock).not.toHaveBeenCalled();
    // the same as in the browser before the features are loaded, so that both render the same page
    expect(growthBook?.ready).toBe(false);
  });

  it('loads the features in the browser', async() => {
    vi.stubGlobal('window', {});

    const growthBook = initGrowthBook('visitor');
    expect(growthBook?.ready).toBe(false);
    await waitForRequest();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://cdn.growthbook.io/api/features/sdk-test');
  });
});
