import type { Page } from '@playwright/test';
import { readFileSync } from 'fs';
import React from 'react';

import { test, expect } from 'playwright/lib';

import PageTitleTruncationStory from './PageTitleTruncationStory';

// Liberation Sans, which replaces Arial on Linux, has the same widths, so the lines break at the same place everywhere.
// Its glyphs are lower than a line of the title, the ones of Poppins are higher.
const FALLBACK_FONT = 'Arial, sans-serif';
const LATE_FONT = `LateFont, ${ FALLBACK_FONT }`;

const LONG_TITLE = 'A very long page title that does not fit on one line of a narrow screen';
const SHORT_TITLE = 'Short title';
// 281px wide in the fallback font and 324px in Poppins
const ALMOST_FITTING_TITLE = 'A title that fits until a web font loads';

// longer than any open or close delay
const SETTLE_MS = 600;

// a web font that arrives when the test calls the returned function;
// it is the Poppins that all tests use, but as a file, because the style sheet of the tests has it built in
const addLateFont = async(page: Page) => {
  const face = readFileSync('./playwright/fonts.css', 'utf8')
    .split('@font-face')
    .find((text) => [ 'Poppins', 'font-weight: 500', 'U+0000-00FF' ].every((part) => text.includes(part)));
  const body = Buffer.from(face?.match(/base64,([^)]+)/)?.[1] ?? '', 'base64');

  let send: () => void;
  const isSent = new Promise<void>((resolve) => {
    send = resolve;
  });

  await page.route('**/late-font.woff2', async(route) => {
    await isSent;
    await route.fulfill({ contentType: 'font/woff2', body });
  });
  await page.addStyleTag({
    content: '@font-face { font-family: LateFont; font-weight: 500; font-display: swap; src: url("/late-font.woff2") format("woff2"); }',
  });

  return async() => {
    send();
    await page.evaluate(async() => {
      await document.fonts.load('500 18px LateFont');
    });
  };
};

// the heading is always one line high, the text inside has its full height
const getLineCount = (page: Page) => page.getByRole('heading').evaluate((node) => {
  const textHeight = node.firstElementChild?.getBoundingClientRect().height ?? 0;
  return Math.round(textHeight / node.getBoundingClientRect().height);
});

const getTooltip = (page: Page) => page.getByRole('tooltip');

test.describe('tap', () => {
  test.use({ viewport: { width: 300, height: 300 }, hasTouch: true });

  // a new page starts with the pointer in its corner; keep it away from the content
  test.beforeEach(({ page }) => page.mouse.move(280, 280));

  // the title is measured shortly after its text or its font has changed, so the first tap may come too early
  const openTooltip = (page: Page) => expect(async() => {
    await page.getByRole('heading').tap();
    await expect(getTooltip(page)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 4_000 });

  test('a long title has a tooltip when its font was there first', async({ render, page }) => {
    const sendFont = await addLateFont(page);
    await sendFont();
    await render(<PageTitleTruncationStory font={ LATE_FONT } titles={ [ LONG_TITLE ] }/>);
    await expect.poll(() => getLineCount(page)).toBe(3);

    await openTooltip(page);
    await expect(getTooltip(page)).toHaveText(LONG_TITLE);
  });

  test('a long title has a tooltip when its font arrives late', async({ render, page }) => {
    const sendFont = await addLateFont(page);
    await render(<PageTitleTruncationStory font={ LATE_FONT } titles={ [ LONG_TITLE ] }/>);
    await expect.poll(() => getLineCount(page)).toBe(2);

    await sendFont();
    await expect.poll(() => getLineCount(page)).toBe(3);

    await openTooltip(page);
    await expect(getTooltip(page)).toHaveText(LONG_TITLE);
  });

  test('a long title has a tooltip when its font never arrives', async({ render, page }) => {
    await render(<PageTitleTruncationStory font={ FALLBACK_FONT } titles={ [ LONG_TITLE ] }/>);
    await expect.poll(() => getLineCount(page)).toBe(2);

    await openTooltip(page);
    await expect(getTooltip(page)).toHaveText(LONG_TITLE);
  });

  test('a title that stops fitting when its font arrives gets a tooltip', async({ render, page }) => {
    const sendFont = await addLateFont(page);
    await render(<PageTitleTruncationStory font={ LATE_FONT } titles={ [ ALMOST_FITTING_TITLE ] }/>);
    await expect.poll(() => getLineCount(page)).toBe(1);

    await sendFont();
    await expect.poll(() => getLineCount(page)).toBe(2);

    await openTooltip(page);
    await expect(getTooltip(page)).toHaveText(ALMOST_FITTING_TITLE);
  });

  test('a title that fits has no tooltip, before and after its font arrives', async({ render, page }) => {
    const sendFont = await addLateFont(page);
    await render(<PageTitleTruncationStory font={ LATE_FONT } titles={ [ SHORT_TITLE ] }/>);

    // a tap before the title is measured would open nothing in any case
    await page.waitForTimeout(SETTLE_MS);
    await page.getByRole('heading').tap();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();

    await sendFont();
    await page.waitForTimeout(SETTLE_MS);
    await page.getByRole('heading').tap();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('a short title that becomes long gets a tooltip', async({ render, page }) => {
    // so long that the number of its lines is beyond doubt in any font
    const title = `${ LONG_TITLE } `.repeat(4).trim();
    await render(<PageTitleTruncationStory font={ FALLBACK_FONT } titles={ [ SHORT_TITLE, title ] }/>);

    await page.getByText('next title').click();
    await expect(page.getByRole('heading')).toHaveText(title);

    await openTooltip(page);
    await expect(getTooltip(page)).toHaveText(title);
  });

  test('a long title that becomes short loses its tooltip', async({ render, page }) => {
    const title = `${ LONG_TITLE } `.repeat(4).trim();
    await render(<PageTitleTruncationStory font={ FALLBACK_FONT } titles={ [ title, SHORT_TITLE ] }/>);

    await page.getByText('next title').click();
    await expect(page.getByRole('heading')).toHaveText(SHORT_TITLE);
    await page.waitForTimeout(SETTLE_MS);

    await page.getByRole('heading').tap();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });
});

test.describe('mouse', () => {
  // wide enough for the long title in the fallback font (929px) but not in Poppins (1062px)
  test.use({ viewport: { width: 1010, height: 400 } });

  test.beforeEach(({ page }) => page.mouse.move(900, 380));

  test('a title that stops fitting when its font arrives gets a tooltip', async({ render, page }) => {
    const sendFont = await addLateFont(page);
    await render(<PageTitleTruncationStory font={ LATE_FONT } titles={ [ LONG_TITLE ] }/>);
    await expect.poll(() => getLineCount(page)).toBe(1);

    await sendFont();
    await expect.poll(() => getLineCount(page)).toBe(2);

    await expect(async() => {
      await page.mouse.move(900, 380);
      await page.getByRole('heading').hover();
      await expect(getTooltip(page)).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 4_000 });
    await expect(getTooltip(page)).toHaveText(LONG_TITLE);
  });

  test('a title that fits has no tooltip', async({ render, page }) => {
    await render(<PageTitleTruncationStory font={ FALLBACK_FONT } titles={ [ SHORT_TITLE ] }/>);

    // a hover before the title is measured would open nothing in any case
    await page.waitForTimeout(SETTLE_MS);
    await page.getByRole('heading').hover();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });
});
