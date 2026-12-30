import React from 'react';

import config from 'configs/app';
import * as ensDomainMock from 'mocks/ens/domain';
import * as ensDomainEventsMock from 'mocks/ens/events';
import { test, expect } from 'playwright/lib';

import NameDomain from './NameDomain';

test('keeps a literal escape in the displayed domain and API path +@mobile', async({ render, mockTextAd, mockApiResponse, page }) => {
  const name = 'x%41.vc';
  await mockTextAd();
  const url = await mockApiResponse('bens:domain_info', { ...ensDomainMock.ensDomainA, name }, {
    pathParams: { chainId: config.chain.id, name },
  });

  const [ request, component ] = await Promise.all([
    page.waitForRequest((request) => request.url().startsWith(new URL('.', url).href)),
    render(<NameDomain/>, { hooksConfig: { router: { query: { name }, isReady: true } } }),
  ]);
  expect(new URL(request.url()).pathname).toMatch(/\/domains\/x%2541\.vc$/);
  await expect(component.getByText(name, { exact: true }).first()).toBeVisible();
});

test('details tab', async({ render, mockTextAd, mockApiResponse, mockAssetResponse }) => {
  await mockTextAd();
  await mockApiResponse('bens:domain_info', ensDomainMock.ensDomainA, {
    pathParams: { chainId: config.chain.id, name: ensDomainMock.ensDomainA.name },
  });
  await mockAssetResponse(ensDomainMock.ensDomainA.protocol?.icon_url as string, './playwright/mocks/image_s.jpg');

  const component = await render(
    <NameDomain/>,
    { hooksConfig: {
      router: {
        query: { name: ensDomainMock.ensDomainA.name },
        isReady: true,
      },
    } },
  );
  await expect(component).toHaveScreenshot();
});

test('history tab +@mobile', async({ render, mockTextAd, mockApiResponse, mockAssetResponse }) => {
  await mockTextAd();
  await mockApiResponse('bens:domain_info', ensDomainMock.ensDomainA, {
    pathParams: { chainId: config.chain.id, name: ensDomainMock.ensDomainA.name },
  });
  await mockApiResponse('bens:domain_events', {
    items: [
      ensDomainEventsMock.ensDomainEventA,
      ensDomainEventsMock.ensDomainEventB,
    ],
  }, {
    pathParams: { chainId: config.chain.id, name: ensDomainMock.ensDomainA.name },
  });
  await mockAssetResponse(ensDomainMock.ensDomainA.protocol?.icon_url as string, './playwright/mocks/image_s.jpg');
  const component = await render(
    <NameDomain/>,
    { hooksConfig: {
      router: {
        query: { name: ensDomainMock.ensDomainA.name, tab: 'history' },
        isReady: true,
      },
    } },
  );
  await expect(component).toHaveScreenshot();
});
