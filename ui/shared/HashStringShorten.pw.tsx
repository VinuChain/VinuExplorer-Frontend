import { Box } from '@chakra-ui/react';
import type { Page } from '@playwright/test';
import React from 'react';

import { FALLBACK_FONT } from 'playwright/helpers/lateFont';
import { test, expect } from 'playwright/lib';
import { Link } from 'toolkit/chakra/link';

import HashStringShorten from './HashStringShorten';
import HashStringShortenDynamic from './HashStringShortenDynamic';
import HashStringShortenDynamicLinkStory from './HashStringShortenDynamicLinkStory';

const HASH = '0x376db52955d5bce114d0ccea2dcf22289b4eae1b86bcae5a59bb5fdbfef48899';
const SHORT_HASH = '0x376d';

// longer than any open or close delay
const SETTLE_MS = 600;

const getHash = (page: Page) => page.getByText(/^0x/);
const getHashLink = (page: Page) => page.getByRole('link', { name: '0x' });
const getNextLink = (page: Page) => page.getByRole('link', { name: 'next' });
const getTooltip = (page: Page) => page.getByRole('tooltip');

const getLinks = (hash: React.ReactElement) => (
  <Box w="200px" mt="100px">
    <Link href="#hash" display="block" whiteSpace="nowrap">{ hash }</Link>
    <Link href="#next">next</Link>
  </Box>
);

test('keyboard focus reveals the full hash when three dots replace three characters +@dark-mode', async({ render, page }) => {
  const hash = '0x123456789';
  await page.mouse.move(280, 280);
  await render(getLinks(
    <Box w="10ch" css={{ fontFamily: FALLBACK_FONT }}>
      <HashStringShortenDynamic hash={ hash }/>
    </Box>,
  ));
  await expect(getHashLink(page)).toHaveText('0x12...6789');

  await page.keyboard.press('Tab');
  await expect(getHashLink(page)).toBeFocused();
  await expect(getTooltip(page)).toHaveText(hash, { useInnerText: true });
  await expect(getHashLink(page)).toHaveAccessibleDescription(hash);

  await page.keyboard.press('Tab');
  await expect(getNextLink(page)).toBeFocused();
  await expect(getTooltip(page)).toBeHidden();
  await expect(getHashLink(page)).toHaveAccessibleDescription('');
});

test('the tooltip of a focused link stays open and shows the new hash when the hash changes', async({ render, page }) => {
  const newHash = '0xc35cc7223b0175245e9964f2e3119c261e8e21f9b4eae1b86bcae5a59bb51234';
  await page.mouse.move(280, 280);
  await render(<HashStringShortenDynamicLinkStory hashes={ [ HASH, newHash ] }/>);
  await expect(getHashLink(page)).toHaveText(/^0x376d.*\.\.\.8899$/);
  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toHaveText(HASH, { useInnerText: true });

  // unlike a real click, this one does not move the focus
  await page.getByRole('button', { name: 'change' }).evaluate((button: HTMLButtonElement) => button.click());
  await expect(getHashLink(page)).toHaveText(/^0xc35c.*\.\.\.1234$/);
  await page.waitForTimeout(SETTLE_MS);
  await expect(getHashLink(page)).toBeFocused();
  await expect(getTooltip(page)).toHaveText(newHash, { useInnerText: true });
  await expect(getHashLink(page)).toHaveAccessibleDescription(newHash);
});

const COMPONENTS = [
  {
    name: 'constant length',
    hash: <HashStringShorten hash={ HASH }/>,
    shortHash: <HashStringShorten hash={ SHORT_HASH }/>,
    hashWithoutTooltip: <HashStringShorten hash={ HASH } noTooltip/>,
  },
  {
    name: 'dynamic length',
    hash: <HashStringShortenDynamic hash={ HASH }/>,
    shortHash: <HashStringShortenDynamic hash={ SHORT_HASH }/>,
    hashWithoutTooltip: <HashStringShortenDynamic hash={ HASH } noTooltip/>,
  },
];

COMPONENTS.forEach(({ name, hash, shortHash, hashWithoutTooltip }) => {
  test.describe(`${ name }`, () => {
    // a new page starts with the pointer in its corner; keep it away from the content
    test.beforeEach(({ page }) => page.mouse.move(280, 280));

    test('the keyboard focus on the link shows the whole hash', async({ render, page }) => {
      await render(getLinks(hash));
      await expect(getHash(page)).toHaveText(/\.\.\./);

      await page.keyboard.press('Tab');
      await expect(getHashLink(page)).toBeFocused();
      // only what is visible: the tooltip also has a hidden text for a screen reader
      await expect(getTooltip(page)).toHaveText(HASH, { useInnerText: true });
      await expect(getHashLink(page)).toHaveAccessibleDescription(HASH);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeHidden();
      await expect(getHashLink(page)).toHaveAccessibleDescription('');
    });

    test('the hash is not a Tab stop of its own', async({ render, page }) => {
      await render(getLinks(hash));
      await expect(getHash(page)).toHaveText(/\.\.\./);

      await page.keyboard.press('Tab');
      await expect(getHashLink(page)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(getNextLink(page)).toBeFocused();
    });

    test('hovering a hash outside a link shows all of it', async({ render, page }) => {
      await render(<Box w="200px" mt="100px" whiteSpace="nowrap">{ hash }</Box>);
      await expect(getHash(page)).toHaveText(/\.\.\./);

      await getHash(page).hover();
      await expect(getTooltip(page)).toHaveText(HASH, { useInnerText: true });
    });

    test('a hash that is not cut has no tooltip', async({ render, page }) => {
      await render(getLinks(shortHash));
      await expect(getHashLink(page)).toHaveText(SHORT_HASH);

      await page.keyboard.press('Tab');
      await expect(getHashLink(page)).toBeFocused();
      await getHash(page).hover();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeHidden();
      await expect(getHashLink(page)).toHaveAccessibleDescription('');
    });

    test('a hash without a tooltip gets none from the focus', async({ render, page }) => {
      await render(getLinks(hashWithoutTooltip));
      await expect(getHash(page)).toHaveText(/\.\.\./);

      await page.keyboard.press('Tab');
      await expect(getHashLink(page)).toBeFocused();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeHidden();
    });
  });
});
