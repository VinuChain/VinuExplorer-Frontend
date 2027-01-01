import React from 'react';

import { expectFocusRing } from 'playwright/helpers/focusRing';
import { test, expect } from 'playwright/lib';

import SocketNewItemsNotice from './SocketNewItemsNotice';

const hooksConfig = {
  router: {
    pathname: '/tx/[hash]',
    query: {},
  },
};

test('2 new items in validated txs list +@dark-mode', async({ render }) => {
  const component = await render(<SocketNewItemsNotice url="/" num={ 2 }/>, { hooksConfig });
  await expect(component).toHaveScreenshot();
});

test('shows keyboard focus on the new transactions button +@dark-mode', async({ render, page }) => {
  const component = await render(<SocketNewItemsNotice num={ 2 }/>, { hooksConfig });
  const button = component.getByRole('button', { name: '2 more transactions' });
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await expectFocusRing(button);
});

test('connection loss', async({ render }) => {
  const component = await render(<SocketNewItemsNotice url="/" showErrorAlert/>, { hooksConfig });
  await expect(component).toHaveScreenshot();
});

test('fetching', async({ render }) => {
  const component = await render(<SocketNewItemsNotice url="/"/>, { hooksConfig });
  await expect(component).toHaveScreenshot();
});
