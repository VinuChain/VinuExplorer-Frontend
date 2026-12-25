import type { Page } from '@playwright/test';
import React from 'react';

import { getCounts, startCounting } from 'playwright/helpers/focusCounts';
import HydrationStory from 'playwright/HydrationStory';
import { test, expect } from 'playwright/lib';

import { TruncatedLinkStory, TruncatedTextLinkStory, TruncatedTextRowStory } from './TruncatedTextLinkStory';

const LONG_TEXT = 'a long text that does not fit';
const OTHER_LONG_TEXT = 'one more long text that does not fit';
const SHORT_TEXT = 'fits';

// the element of the text is wider than what is visible of it, so its center can be outside
const AT_START = { position: { x: 5, y: 5 } };

// longer than any open or close delay
const SETTLE_MS = 600;

const getLink = (page: Page) => page.getByRole('link');
const getNextButton = (page: Page) => page.getByRole('button', { name: 'Next' });
const getTooltip = (page: Page) => page.getByRole('tooltip');
const getTextInLink = (page: Page) => getLink(page).getByText(LONG_TEXT, { exact: true });
const getRowClicks = (page: Page, count: number) => page.getByText(`clicks on the row: ${ count }`, { exact: true });

// the story shows it only if the page was not loaded again, and if the link has got the click
const expectOneRouterVisit = async(page: Page) => {
  await expect(page.getByText('routed to /target/0', { exact: true })).toBeVisible();
  await expect(page.getByText('clicks on the link: 1', { exact: true })).toBeVisible();
};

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

  test('does not describe the link or its text with the same text again', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await expect(getLink(page)).toHaveAccessibleName(new RegExp(LONG_TEXT));
    await expect(getLink(page)).toHaveAccessibleDescription('');
    await expect(getLink(page).locator('[aria-describedby]')).toHaveCount(0);
  });

  test('Escape closes the tooltip and keeps the focus', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(getTooltip(page)).toBeHidden();
    await expect(getLink(page)).toBeFocused();
  });

  test('keeps the tooltip open when a mouse passes over the text', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await getTextInLink(page).hover(AT_START);
    await page.mouse.move(1000, 600);
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(getNextButton(page)).toBeFocused();
    await expect(getTooltip(page)).toBeHidden();
  });

  test('keeps the tooltip open when the mouse that has opened it leaves', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await getTextInLink(page).hover(AT_START);
    await expect(getTooltip(page)).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(getLink(page)).toBeFocused();
    await page.mouse.move(1000, 600);
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(getNextButton(page)).toBeFocused();
    await expect(getTooltip(page)).toBeHidden();
  });

  test('leaves the tooltip open for the mouse that is still on the text, until the mouse leaves too', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await getTextInLink(page).hover(AT_START);
    await expect(getTooltip(page)).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(getLink(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(getNextButton(page)).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await page.mouse.move(1000, 600);
    await expect(getTooltip(page)).toBeHidden();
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
    // and it stays like this
    await page.waitForTimeout(SETTLE_MS);
    expect(await getCounts(page)).toEqual({ listeners: 1, layoutReads: 0 });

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

test.describe('a click on shortened text', () => {
  test.beforeEach(({ page }) => page.mouse.move(1000, 600));

  test('in a link opens its page and closes the tooltip', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await getTextInLink(page).hover(AT_START);
    await expect(getTooltip(page)).toBeVisible();
    await getTextInLink(page).click(AT_START);
    await expectOneRouterVisit(page);
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('in a link with Ctrl opens its page in a new tab and closes the tooltip', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await getTextInLink(page).hover(AT_START);
    await expect(getTooltip(page)).toBeVisible();
    const newTab = page.context().waitForEvent('page');
    await getTextInLink(page).click({ ...AT_START, modifiers: [ 'ControlOrMeta' ] });
    await expect(await newTab).toHaveURL(/\/target\/0$/);
    await expect(getTooltip(page)).toBeHidden();
    await expect(page.getByText('routed to nowhere', { exact: true })).toBeVisible();
  });

  test('in a link with a pen opens its page and leaves no tooltip open', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);
    const box = await getTextInLink(page).boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const pen = { x: Number(box?.x) + 20, y: Number(box?.y) + 5, pointerType: 'pen' as const };

    await cdp.send('Input.dispatchMouseEvent', { ...pen, type: 'mouseMoved' });
    await cdp.send('Input.dispatchMouseEvent', { ...pen, type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, force: 0.5 });
    await cdp.send('Input.dispatchMouseEvent', { ...pen, type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1 });
    await expectOneRouterVisit(page);
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('in a row that is not a link closes the tooltip and does not reach the row', async({ render, page }) => {
    await render(<TruncatedTextRowStory text={ LONG_TEXT }/>);

    await page.getByText(LONG_TEXT, { exact: true }).hover(AT_START);
    await expect(getTooltip(page)).toBeVisible();
    // the first one is in the row, the other one in the tooltip
    await page.getByText(LONG_TEXT, { exact: true }).first().click(AT_START);
    await expect(getTooltip(page)).toBeHidden();
    await expect(getRowClicks(page, 0)).toBeVisible();

    await page.getByText('icon', { exact: true }).click();
    await expect(getRowClicks(page, 1)).toBeVisible();
  });
});

test.describe('a tap on shortened text', () => {
  test.use({ viewport: { width: 300, height: 600 }, hasTouch: true });

  // a new page starts with the pointer in its corner; keep it away from the content
  test.beforeEach(({ page }) => page.mouse.move(280, 580));

  test('in a link opens its page and leaves no tooltip open', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await getTextInLink(page).tap(AT_START);
    await expectOneRouterVisit(page);
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('in a link does the same when a mouse has opened the tooltip', async({ render, page }) => {
    await render(<TruncatedTextLinkStory texts={ [ LONG_TEXT ] }/>);

    await getTextInLink(page).hover(AT_START);
    await expect(getTooltip(page)).toBeVisible();
    await getTextInLink(page).tap(AT_START);
    await expectOneRouterVisit(page);
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('in a row that is not a link opens the tooltip and does not reach the row', async({ render, page }) => {
    await render(<TruncatedTextRowStory text={ LONG_TEXT }/>);

    await page.getByText(LONG_TEXT, { exact: true }).tap(AT_START);
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();
    await expect(getRowClicks(page, 0)).toBeVisible();

    await page.getByText('icon', { exact: true }).tap();
    await expect(getRowClicks(page, 1)).toBeVisible();
  });
});
