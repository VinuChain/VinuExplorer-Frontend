import type { Page } from '@playwright/test';
import React from 'react';

import { getCounts, startCounting } from 'playwright/helpers/focusCounts';
import HydrationStory from 'playwright/HydrationStory';
import { test, expect } from 'playwright/lib';

import { TruncatedLinkStory, TruncatedTextLinkStory } from './TruncatedTextLinkStory';

const LONG_TEXT = 'a long text that does not fit';
const OTHER_LONG_TEXT = 'one more long text that does not fit';
const SHORT_TEXT = 'fits';

// longer than any open or close delay
const SETTLE_MS = 600;

const getLink = (page: Page) => page.getByRole('link');
const getNextButton = (page: Page) => page.getByRole('button', { name: 'Next' });
const getTooltip = (page: Page) => page.getByRole('tooltip');

test.describe('keyboard focus on a link', () => {
  // a new page starts with the pointer in its corner; keep it away from the content
  test.beforeEach(({ page }) => page.mouse.move(1000, 600));

  test('shows all of its shortened text until the focus leaves', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await page.keyboard.press('Tab');
    await expect(getLink(page)).toBeFocused();
    await expect(getTooltip(page)).toBeVisible();
    await expect(getTooltip(page)).toHaveText(LONG_TEXT);
    await expect(getLink(page)).toBeFocused();

    // the text is no tab stop of its own
    await page.keyboard.press('Tab');
    await expect(getNextButton(page)).toBeFocused();
    await expect(getTooltip(page)).toBeHidden();
  });

  test('Escape closes the tooltip and keeps the focus', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(getTooltip(page)).toBeHidden();
    await expect(getLink(page)).toBeFocused();
  });

  test('shows only the first text that is cut', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ SHORT_TEXT, LONG_TEXT, OTHER_LONG_TEXT ] }/>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toHaveCount(1);
    await expect(getTooltip(page)).toHaveText(LONG_TEXT);
  });

  test('shows nothing if the text fits', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ SHORT_TEXT ] }/>);

    await page.keyboard.press('Tab');
    await expect(getLink(page)).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('is not the focus of a click, which shows nothing', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await page.getByText('icon', { exact: true }).click();
    await expect(getLink(page)).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('measures nothing before it comes, with hundreds of links', async({ render, page }) => {
    await startCounting(page);
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] } count={ 300 }/>);
    await expect(getLink(page)).toHaveCount(300);

    await expect.poll(() => getCounts(page)).toEqual({ listeners: 1, layoutReads: 0 });

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    expect((await getCounts(page)).listeners).toBe(1);
  });

  test.describe('from before the scripts of the page have run', () => {
    test('shows the shortened text of the link', async({ render, page }) => {
      await render(<HydrationStory><TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/></HydrationStory>);
      await expect(getLink(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      // an event without a press, so the link keeps the focus
      await page.getByRole('button', { name: 'Hydrate' }).dispatchEvent('click');
      await expect(getTooltip(page)).toBeVisible();
      await expect(getTooltip(page)).toHaveText(LONG_TEXT);
      await expect(getLink(page)).toBeFocused();
    });

    test('shows a link that is itself the shortened text', async({ render, page }) => {
      await render(<HydrationStory><TruncatedLinkStory text={ LONG_TEXT }/></HydrationStory>);
      await expect(getLink(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await page.getByRole('button', { name: 'Hydrate' }).dispatchEvent('click');
      await expect(getTooltip(page)).toBeVisible();
      await expect(getTooltip(page)).toHaveText(LONG_TEXT);
      await expect(getLink(page)).toBeFocused();
    });
  });
});
