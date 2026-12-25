import type { Page } from '@playwright/test';
import React from 'react';

import { getCounts, startCounting } from 'playwright/helpers/focusCounts';
import HydrationStory from 'playwright/HydrationStory';
import { test, expect } from 'playwright/lib';

import LinkTextTooltipStory from './LinkTextTooltipStory';

// longer than any open or close delay
const SETTLE_MS = 600;

const getIcon = (page: Page) => page.getByText('icon', { exact: true });
const getText = (page: Page) => page.getByText('text', { exact: true });
const getLink = (page: Page) => page.getByRole('link');
const getButton = (page: Page, name: 'Add' | 'Remove' | 'Enable' | 'Disable') => page.getByRole('button', { name });
const getTooltip = (page: Page) => page.getByRole('tooltip');

// an event without a press, so the focus stays where it is and nothing else closes the tooltip
const clickWithoutPress = (page: Page, name: Parameters<typeof getButton>[1]) => getButton(page, name).dispatchEvent('click');

// counts the moments when the link names an element that is not in the page; call it before the render
const startWatchingDescription = (page: Page) => page.evaluate(() => {
  const moments = { described: 0, broken: 0 };
  Object.assign(window, { moments });

  new MutationObserver(() => {
    const ids = document.querySelector('a')?.getAttribute('aria-describedby')?.split(' ') ?? [];
    moments.described += ids.length > 0 ? 1 : 0;
    moments.broken += ids.some((id) => !document.getElementById(id)) ? 1 : 0;
  }).observe(document.body, { attributes: true, childList: true, subtree: true });
});

const expectDescriptionWasNeverBroken = async(page: Page) => {
  const moments = await page.evaluate(() => (window as unknown as { moments: { described: number; broken: number } }).moments);
  expect(moments.described).toBeGreaterThan(0);
  expect(moments.broken).toBe(0);
};

test.describe('mouse and keyboard', () => {
  // a new page starts with the pointer in its corner; keep it away from the content
  test.beforeEach(({ page }) => page.mouse.move(1000, 600));

  test('a click on the link does not open the tooltip of its text', async({ render, page }) => {
    await render(<LinkTextTooltipStory/>);

    await getIcon(page).click();
    await expect(page.getByRole('link')).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('hundreds of texts share one listener, and none is measured before its link gets the focus', async({ render, page }) => {
    await startCounting(page);
    await render(<LinkTextTooltipStory count={ 300 }/>);
    await expect(page.getByRole('link')).toHaveCount(300);

    await expect.poll(() => getCounts(page)).toEqual({ listeners: 1, layoutReads: 0 });

    await page.keyboard.press('Tab');
    await expect(page.getByText('full text 0', { exact: true })).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByText('full text 1', { exact: true })).toBeVisible();
    await expect(page.getByText('full text 0', { exact: true })).toBeHidden();
    expect((await getCounts(page)).listeners).toBe(1);
  });

  test('a link that got the keyboard focus before the scripts of the page have run opens the tooltip of its text', async({ render, page }) => {
    await render(<HydrationStory><LinkTextTooltipStory/></HydrationStory>);
    await expect(getLink(page)).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(getLink(page)).toBeFocused();
    // like `clickWithoutPress`
    await page.getByRole('button', { name: 'Hydrate' }).dispatchEvent('click');
    await expect(getTooltip(page)).toBeVisible();
    await expect(getLink(page)).toBeFocused();
    await expect(getLink(page)).toHaveAccessibleDescription('full text 0');
  });

  test.describe('a text that comes when the link already has the focus', () => {
    test('opens its tooltip if the focus came from the keyboard', async({ render, page }) => {
      await render(<LinkTextTooltipStory textComesLater/>);
      await expect(getLink(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await clickWithoutPress(page, 'Add');
      await expect(getText(page)).toBeVisible();
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toBeFocused();
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');

      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });

    test('has no tooltip if the focus came from a click', async({ render, page }) => {
      await render(<LinkTextTooltipStory textComesLater/>);

      await getIcon(page).click();
      await expect(getLink(page)).toBeFocused();
      await clickWithoutPress(page, 'Add');
      await expect(getText(page)).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getLink(page)).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });

    test('has no tooltip if the focus has moved on', async({ render, page }) => {
      await render(<LinkTextTooltipStory textComesLater/>);
      await expect(getLink(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Add')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(getText(page)).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeHidden();
    });

    test('does not open its tooltip again after Escape', async({ render, page }) => {
      await render(<LinkTextTooltipStory textComesLater/>);
      await expect(getLink(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await clickWithoutPress(page, 'Add');
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(getTooltip(page)).toBeHidden();

      await clickWithoutPress(page, 'Remove');
      await clickWithoutPress(page, 'Add');
      await expect(getText(page)).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeHidden();

      await clickWithoutPress(page, 'Disable');
      await clickWithoutPress(page, 'Enable');
      await expect(getButton(page, 'Disable')).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getLink(page)).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });
  });

  test.describe('the description of the link', () => {
    test('has the tooltip that the keyboard focus opened, until it closes', async({ render, page }) => {
      await startWatchingDescription(page);
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');

      await page.keyboard.press('Escape');
      await expect(getLink(page)).toHaveAccessibleDescription('');
      await expect(getLink(page)).not.toHaveAttribute('aria-describedby');
      await expect(getTooltip(page)).toBeHidden();
      await expectDescriptionWasNeverBroken(page);
    });

    test('keeps what the link had before', async({ render, page }) => {
      await render(<LinkTextTooltipStory hasOwnDescription/>);

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('own description full text 0');

      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await expect(getLink(page)).toHaveAccessibleDescription('own description');
      await expect(getLink(page)).toHaveAttribute('aria-describedby', 'own-description');
    });

    test('loses the tooltip of a text that is removed while it is open', async({ render, page }) => {
      await startWatchingDescription(page);
      await render(<LinkTextTooltipStory hasOwnDescription/>);

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('own description full text 0');

      await clickWithoutPress(page, 'Remove');
      await expect(getText(page)).toBeHidden();
      await expect(getLink(page)).toBeFocused();
      await expect(getLink(page)).toHaveAttribute('aria-describedby', 'own-description');
      await expect(getTooltip(page)).toBeHidden();
      await expectDescriptionWasNeverBroken(page);
    });

    test('does not change when hover opens the tooltip of a link with the focus', async({ render, page }) => {
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(getTooltip(page)).toBeHidden();

      await getText(page).hover();
      await expect(getTooltip(page)).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getLink(page)).toBeFocused();
      await expect(getLink(page)).toHaveAccessibleDescription('');
    });

    test('has the tooltip that was already open when the focus came', async({ render, page }) => {
      await render(<LinkTextTooltipStory/>);

      await getText(page).hover();
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toHaveAccessibleDescription('');

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');
    });

    test('stays while the pointer comes and goes', async({ render, page }) => {
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');

      // the tooltip starts to close when the pointer leaves the text, and opens again when it is back in time
      await getText(page).hover();
      await page.mouse.move(1000, 600);
      await getText(page).hover();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');
    });
  });
});

test.describe('touch', () => {
  test.use({ viewport: { width: 300, height: 600 }, hasTouch: true });

  test('a tap on the link does not open the tooltip of its text', async({ render, page }) => {
    await render(<LinkTextTooltipStory/>);

    await getIcon(page).tap();
    await expect(page.getByRole('link')).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });
});
