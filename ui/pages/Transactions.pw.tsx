import React from 'react';

import * as txMock from 'mocks/txs/tx';
import * as socketServer from 'playwright/fixtures/socketServer';
import { test as base, expect } from 'playwright/lib';
import { HOMEPAGE_STATS } from 'stubs/stats';
import { TXS_STATS, TXS_STATS_MICROSERVICE } from 'stubs/tx';

import Transactions from './Transactions';

const test = base.extend<socketServer.SocketServerFixture>({
  createSocket: socketServer.createSocket,
});

test('retains transactions and announcements through a failed refresh +@mobile', async({
  render, mockApiResponse, mockTextAd, page, createSocket,
}) => {
  await mockTextAd();
  await mockApiResponse('general:stats', HOMEPAGE_STATS);
  await mockApiResponse('general:txs_stats', TXS_STATS);
  await mockApiResponse('stats:pages_transactions', TXS_STATS_MICROSERVICE);
  await page.evaluate(() => {
    document.cookie = 'txs_sort=value-desc; path=/';
  });
  const larger = { ...txMock.withContractCreation, value: '2000' };
  const firstPage = { items: [ { ...txMock.base, value: '1000' }, larger ], next_page_params: null };
  const url = await mockApiResponse('general:txs_validated', firstPage, { queryParams: { filter: 'validated' } });
  const connected = createSocket().then(async(socket) => ({
    socket, channel: await socketServer.joinChannel(socket, 'transactions:new_transaction'),
  }));
  await render(<Transactions/>, { hooksConfig: { router: { pathname: '/txs', query: {} } } }, { withSocket: true });

  const { socket, channel } = await connected;
  const row = page.locator(`a[href*="/tx/${ txMock.base.hash }"]:visible`).first();
  const firstHash = page.locator('a[href*="/tx/"]:visible').first();
  const refresh = page.getByRole('button', { name: 'Refresh transactions' });
  const notice = page.getByRole('button', { name: '1 more transaction' });
  const warning = page.getByText('Something went wrong.', { exact: false });
  await expect(row).toBeVisible();
  await expect(firstHash).toHaveAttribute('href', new RegExp(larger.hash));
  socketServer.sendMessage(socket, channel, 'transaction', { transaction: 1 });
  await expect(notice).toBeVisible();

  await page.route(url, (route) => route.fulfill({ status: 400, json: { message: 'Request failed' } }), { times: 1 });
  await refresh.click();
  await expect(warning).toBeVisible();
  await expect(row).toBeVisible();
  await expect(firstHash).toHaveAttribute('href', new RegExp(larger.hash));
  await expect(notice).toBeVisible();
  await expect(refresh).toBeEnabled();

  const response = Promise.withResolvers<void>();
  let requests = 0;
  await page.route(url, async(route) => {
    requests++;
    await response.promise;
    await route.fulfill({ json: firstPage });
  });
  await Promise.all([ page.waitForRequest(url), refresh.click() ]);
  socketServer.sendMessage(socket, channel, 'transaction', { transaction: 1 });
  await expect(page.getByRole('button', { name: '2 more transactions' })).toBeVisible();
  await refresh.click();
  response.resolve();
  await expect(warning).toBeHidden();
  await expect(notice).toBeVisible();
  expect(requests).toBe(1);
});
