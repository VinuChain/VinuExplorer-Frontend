import { Box } from '@chakra-ui/react';
import React from 'react';

import * as tokens from 'mocks/tokens/tokenInfo';
import { ENVS_MAP } from 'playwright/fixtures/mockEnvs';
import { test, expect } from 'playwright/lib';
import { ACTION_BAR_HEIGHT_DESKTOP } from 'ui/shared/ActionBar';
import LayoutDefault from 'ui/shared/layout/Layout';

import Tokens from './Tokens';

const EXPECT_TIMEOUT = 15_000;

const memeTag = {
  slug: 'meme',
  name: 'Meme',
  tagType: 'meme' as const,
  ordinal: 0,
  meta: null,
};

const memeToken = {
  ...tokens.tokenInfoERC20b,
  metadata: {
    tags: [ memeTag ],
  },
};

test.setTimeout(30_000);

test.beforeEach(async({ mockTextAd, mockAssetResponse }) => {
  await mockTextAd();
  await mockAssetResponse(tokens.tokenInfoERC20a.icon_url as string, './playwright/mocks/image_svg.svg');
});

const allTokens = {
  items: [
    tokens.tokenInfoERC20a, tokens.tokenInfoERC20b, tokens.tokenInfoERC20c, tokens.tokenInfoERC20d,
    tokens.tokenInfoERC721a, tokens.tokenInfoERC721b, tokens.tokenInfoERC721c,
    tokens.tokenInfoERC1155a, tokens.tokenInfoERC1155b, tokens.tokenInfoERC1155WithoutName,
  ],
  next_page_params: {
    holders_count: 1,
    items_count: 1,
    name: 'a',
    market_cap: '0',
  },
};

// FIXME: test is flaky, screenshot in docker container is different from local
test.skip('base view +@mobile +@dark-mode', async({ render, mockApiResponse }) => {

  await mockApiResponse('general:tokens', allTokens);

  const component = await render(
    <div>
      <Box h={{ base: '134px', lg: 6 }}/>
      <Tokens/>
    </div>,
  );

  await expect(component).toHaveScreenshot();
});

test('with search +@mobile +@dark-mode', async({ render, mockApiResponse }) => {
  const filteredTokens = {
    items: [
      tokens.tokenInfoERC20a, memeToken, tokens.tokenInfoERC20c,
    ],
    next_page_params: null,
  };

  await mockApiResponse('general:tokens', allTokens);
  await mockApiResponse('general:tokens', filteredTokens, { queryParams: { q: 'foo' } });

  const component = await render(
    <div>
      <Box h={{ base: '134px', lg: 6 }}/>
      <Tokens/>
    </div>,
  );

  await component.getByRole('textbox', { name: 'Token name or symbol' }).focus();
  await component.getByRole('textbox', { name: 'Token name or symbol' }).fill('foo');
  await component.getByRole('textbox', { name: 'Token name or symbol' }).blur();

  await expect(component).toContainText('Meme', { timeout: EXPECT_TIMEOUT });
  await expect(component).toHaveScreenshot({ timeout: EXPECT_TIMEOUT });
});

test('table header stays below the action bar while the page scrolls', async({ render, page, mockApiResponse }) => {
  await mockApiResponse('general:tokens', allTokens);

  const component = await render(
    <div>
      <Tokens/>
      <Box h="2000px"/>
    </div>,
  );

  const header = component.getByRole('columnheader', { name: 'Holders' });
  await expect(header).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(async() => Math.round((await header.boundingBox())?.y ?? -1)).toBe(ACTION_BAR_HEIGHT_DESKTOP);
});

test.describe('full layout on a laptop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the token table does not make the page scroll sideways', async({ render, page, mockApiResponse }) => {
    await mockApiResponse('general:tokens', allTokens);

    const component = await render(<LayoutDefault><Tokens/></LayoutDefault>);

    await expect(component.getByRole('columnheader', { name: 'Holders' })).toBeVisible({ timeout: EXPECT_TIMEOUT });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
});

test.describe('bridged tokens', () => {
  const bridgedTokens = {
    items: [
      tokens.bridgedTokenA,
      tokens.bridgedTokenB,
      tokens.bridgedTokenC,
    ],
    next_page_params: {
      holders_count: 1,
      items_count: 1,
      name: 'a',
      market_cap: null,
    },
  };
  const bridgedFilteredTokens = {
    items: [
      tokens.bridgedTokenC,
    ],
    next_page_params: null,
  };
  const hooksConfig = {
    router: {
      query: { tab: 'bridged' },
    },
  };

  test('base view', async({ render, page, mockApiResponse, mockEnvs }) => {
    await mockEnvs(ENVS_MAP.bridgedTokens);
    await mockApiResponse('general:tokens_bridged', bridgedTokens);
    await mockApiResponse('general:tokens_bridged', bridgedFilteredTokens, { queryParams: { chain_ids: '99' } });

    const component = await render(
      <div>
        <Box h={{ base: '134px', lg: 6 }}/>
        <Tokens/>
      </div>,
      { hooksConfig },
    );

    await expect(component).toHaveScreenshot({ timeout: EXPECT_TIMEOUT });

    await component.getByRole('button', { name: /filter/i }).click();
    await page.locator('label').filter({ hasText: /poa/i }).click();
    await page.click('body');

    await expect(component).toHaveScreenshot({ timeout: EXPECT_TIMEOUT });
  });
});
