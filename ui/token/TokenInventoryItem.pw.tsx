import type { Page } from '@playwright/test';
import React from 'react';

import { tokenInfoERC721a } from 'mocks/tokens/tokenInfo';
import { base as tokenInstance } from 'mocks/tokens/tokenInstance';
import { test, expect } from 'playwright/lib';

import TokenInventoryItemStory from './TokenInventoryItemStory';

const LONG_ID = tokenInstance.id;
const SHORT_ID = '42';

// longer than any open or close delay
const SETTLE_MS = 600;

const getLink = (page: Page, id: string) => page.getByRole('link', { name: id });
const getTooltip = (page: Page) => page.getByRole('tooltip');
// the router gets the click, so the browser doesn't load the whole page again
const getRoute = (page: Page) => page.getByText(`routed to /token/${ tokenInfoERC721a.address_hash }/instance/${ LONG_ID }`);

test.describe('mouse and keyboard', () => {
  // a new page starts with the pointer in its corner; keep it away from the content
  test.beforeEach(({ page }) => page.mouse.move(1000, 600));

  test('hovering a long ID shows all of it', async({ render, page }) => {
    await render(<TokenInventoryItemStory id={ LONG_ID }/>);

    await getLink(page, LONG_ID).hover();
    await expect(getTooltip(page)).toBeVisible();
    await expect(getTooltip(page)).toHaveText(LONG_ID);

    await page.mouse.move(1000, 600);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('focusing a long ID shows all of it', async({ render, page }) => {
    await render(<TokenInventoryItemStory id={ LONG_ID }/>);

    await getLink(page, LONG_ID).focus();
    await expect(getTooltip(page)).toBeVisible();
    await expect(getLink(page, LONG_ID)).toBeFocused();
    // the name of the link is the whole ID already
    await expect(getLink(page, LONG_ID)).toHaveAccessibleDescription('');
  });

  test('the tooltip stays open for the mouse when the focus leaves the ID, until the mouse leaves too', async({ render, page }) => {
    await render(<TokenInventoryItemStory id={ LONG_ID }/>);

    await getLink(page, LONG_ID).hover();
    await expect(getTooltip(page)).toBeVisible();
    await getLink(page, LONG_ID).focus();
    await getLink(page, LONG_ID).blur();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await page.mouse.move(1000, 600);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('an ID that fits has no tooltip', async({ render, page }) => {
    await render(<TokenInventoryItemStory id={ SHORT_ID }/>);

    await getLink(page, SHORT_ID).hover();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('a click on a long ID opens its page', async({ render, page }) => {
    await render(<TokenInventoryItemStory id={ LONG_ID }/>);

    await getLink(page, LONG_ID).click();
    await expect(getRoute(page)).toBeVisible();
  });

  test('Enter on a long ID opens its page', async({ render, page }) => {
    await render(<TokenInventoryItemStory id={ LONG_ID }/>);

    await getLink(page, LONG_ID).press('Enter');
    await expect(getRoute(page)).toBeVisible();
  });
});

test.describe('narrow screen', () => {
  test.use({ viewport: { width: 300, height: 600 } });

  // the first link of the card is its image
  const focusId = async(page: Page) => {
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
  };

  test('the focus ring of a short ID is complete +@dark-mode', async({ render, page }) => {
    const component = await render(<TokenInventoryItemStory id={ SHORT_ID }/>);

    await focusId(page);
    await expect(getLink(page, SHORT_ID)).toBeFocused();
    await expect(component).toHaveScreenshot();
  });

  test('a long ID is cut to one line inside the card', async({ render, page }) => {
    await render(<TokenInventoryItemStory id={ LONG_ID }/>);

    const box = await getLink(page, LONG_ID).evaluate((node) => {
      const { height, right } = node.getBoundingClientRect();
      return { lines: height / parseFloat(getComputedStyle(node).lineHeight), right, isCut: node.scrollWidth > node.clientWidth };
    });
    expect(box.lines).toBeCloseTo(1, 1);
    expect(box.isCut).toBe(true);
    // the border and the padding of the card
    expect(box.right).toBeLessThanOrEqual(300 - 11);
  });
});

test.describe('touch', () => {
  test.use({ viewport: { width: 300, height: 600 }, hasTouch: true });

  test('a tap on a long ID opens its page', async({ render, page }) => {
    await render(<TokenInventoryItemStory id={ LONG_ID }/>);

    await getLink(page, LONG_ID).tap();
    await expect(getRoute(page)).toBeVisible();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });
});
