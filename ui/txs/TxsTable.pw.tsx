import React from 'react';

import { liquidityPoolTag } from 'mocks/metadata/address';
import * as txMock from 'mocks/txs/tx';
import { test, expect } from 'playwright/lib';
import * as pwConfig from 'playwright/utils/config';

import TxsTable from './TxsTable';

const txWithLabel = {
  ...txMock.base,
  from: {
    ...txMock.base.from,
    metadata: { reputation: null, tags: [ liquidityPoolTag ] },
  },
};

test('base view +@dark-mode', async({ render }) => {
  const component = await render(
    <TxsTable
      txs={ [ txWithLabel, txMock.withPendingUpdate ] }
      sort="default"
      // eslint-disable-next-line react/jsx-no-bind
      onSortToggle={ () => {} }
      top={ 0 }
      showBlockInfo
    />,
  );

  await component.getByText('kitty').first().hover();

  await expect(component.getByText('Liquidity Pool')).toBeVisible();
  await expect(component).toHaveScreenshot();
});

test.describe('screen xl', () => {
  test.use({ viewport: pwConfig.viewport.xl });

  test('base view', async({ render }) => {
    const component = await render(
      <TxsTable
        txs={ [ txMock.base, txMock.withWatchListNames ] }
        sort="default"
        // eslint-disable-next-line react/jsx-no-bind
        onSortToggle={ () => {} }
        top={ 0 }
        showBlockInfo
      />,
    );

    await component.getByText('kitty').first().hover();

    await expect(component).toHaveScreenshot();
  });
});
