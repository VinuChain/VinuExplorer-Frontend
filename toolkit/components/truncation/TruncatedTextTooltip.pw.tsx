import type { Page } from '@playwright/test';
import React from 'react';

import { test, expect } from 'playwright/lib';

import { TruncatedTextTooltipStory } from './TruncatedTextTooltipStory';

const NARROW = { width: 300, height: 200 };
const WIDE = { width: 1200, height: 200 };
const OUTSIDE = { x: 280, y: 180 };
// longer than any open or close delay and than the closing animation
const SETTLE_MS = 600;

test.use({ viewport: NARROW });

// a new page starts with the pointer in its corner; keep it away from the content
test.beforeEach(({ page }) => page.mouse.move(OUTSIDE.x, OUTSIDE.y));

const getText = (page: Page) => page.getByRole('button', { name: 'a long text' });
const getTooltip = (page: Page) => page.getByRole('tooltip');

const moveIntoTooltip = async(page: Page) => {
  // the tooltip is already visible while it is in the page corner, before it gets its position below the text
  await expect.poll(async() => (await getTooltip(page).boundingBox())?.y).toBeGreaterThan(80);
  const box = await getTooltip(page).boundingBox();
  if (!box) {
    throw new Error('Tooltip has no box');
  }
  await page.mouse.move(box.x + 12, box.y + box.height / 2, { steps: 5 });
};

test('keyboard focus stays on the same element when the tooltip opens', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);
  const element = await getText(page).elementHandle();

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await expect(getText(page)).toBeFocused();
  expect(await element?.evaluate((node) => node.isConnected && node === document.activeElement)).toBe(true);
  await expect(getText(page)).toHaveAccessibleDescription(/full text/);

  await getText(page).blur();
  await expect(getTooltip(page)).toBeHidden();
});

test('text that fits after a resize does not open the tooltip on click', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();
  await getText(page).click({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeHidden();

  await page.setViewportSize(WIDE);
  await getText(page).click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeHidden();

  await page.setViewportSize(NARROW);
  await getText(page).click({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();
});

test('a resize that makes the text fit closes the open tooltip', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();

  await page.setViewportSize(WIDE);
  await expect(getTooltip(page)).toBeHidden();
});

test('Escape closes the tooltip', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(getTooltip(page)).toBeHidden();
  await expect(getText(page)).toBeFocused();
});

test('the pointer can move into an interactive tooltip and back', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();

  await moveIntoTooltip(page);
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
  await expect(getTooltip(page)).toBeHidden();
});

test('a press inside an interactive tooltip keeps it open, a followed link closes it', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await page.getByText('full text').click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await page.getByRole('link', { name: 'details' }).click();
  await expect(page).toHaveURL(/#details$/);
  await expect(getTooltip(page)).toBeHidden();
});

test('a tooltip that is not interactive closes when the pointer leaves the text', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();
  await moveIntoTooltip(page);
  await expect(getTooltip(page)).toBeHidden();
});

test.describe('touch', () => {
  test.use({ hasTouch: true });

  test('one tap opens the tooltip and leaves it open, the next one closes it', async({ render, page }) => {
    await render(<TruncatedTextTooltipStory/>);

    await getText(page).tap();
    // Chromium sometimes reports right after a tap that the mouse has left the page
    await getText(page).dispatchEvent('mouseout', { relatedTarget: null });
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await getText(page).tap();
    await expect(getTooltip(page)).toBeHidden();
  });

  test('a tap inside an interactive tooltip keeps it open, a tap outside closes it', async({ render, page }) => {
    await render(<TruncatedTextTooltipStory interactive/>);

    await getText(page).tap();
    await expect(getTooltip(page)).toBeVisible();
    await page.getByText('full text').tap({ position: { x: 5, y: 5 } });
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await page.touchscreen.tap(OUTSIDE.x, OUTSIDE.y);
    await expect(getTooltip(page)).toBeHidden();
  });

  // iOS sends no mouse events for a tap on plain content, so the tooltip can't rely on the pointer leaving the text;
  // a touch that has started but not ended sends none in Chromium either
  test('a touch outside closes the tooltip without any mouse event', async({ render, page }) => {
    await render(<TruncatedTextTooltipStory/>);

    await getText(page).hover({ position: { x: 5, y: 5 } });
    await expect(getTooltip(page)).toBeVisible();

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ OUTSIDE ] });
    await expect(getTooltip(page)).toBeHidden();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  });
});
