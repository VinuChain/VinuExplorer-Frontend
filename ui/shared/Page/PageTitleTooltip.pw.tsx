import { Box } from '@chakra-ui/react';
import React from 'react';

import { test, expect } from 'playwright/lib';

import PageTitle from './PageTitle';

const TITLE = 'A very long page title that does not fit on one line of any screen '.repeat(4);
const SHORT_TITLE = 'A page title that only fits on one line of a wide screen';

// a new page starts with the pointer in its corner; keep it away from the content
test.beforeEach(({ page }) => page.mouse.move(280, 280));

test.describe('touch', () => {
  test.use({ viewport: { width: 300, height: 300 }, hasTouch: true });

  test('a tap on a truncated title opens its tooltip, the next one closes it', async({ render, page }) => {
    // the space above keeps the title clear of the page corner, where a tooltip is drawn for a moment before it gets its position
    await render(<Box pt="100px"><PageTitle title={ TITLE }/></Box>);

    await page.getByRole('heading').tap();
    await page.waitForTimeout(600);
    await expect(page.getByRole('tooltip')).toBeVisible();

    await page.getByRole('heading').tap();
    await page.waitForTimeout(600);
    await expect(page.getByRole('tooltip')).toBeHidden();
  });
});

test('hovering a truncated title on desktop shows its tooltip', async({ render, page }) => {
  await render(<PageTitle title={ TITLE }/>);

  await page.getByRole('heading').hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await page.mouse.move(1000, 600);
  await expect(page.getByRole('tooltip')).toBeHidden();
});

test('a title that fits when the pointer enters it does not open its tooltip once it is truncated', async({ render, page }) => {
  await page.setViewportSize({ width: 1400, height: 300 });
  await render(<Box pt="100px"><PageTitle title={ SHORT_TITLE }/></Box>);
  const heading = page.getByRole('heading');

  await heading.hover({ position: { x: 5, y: 5 } });
  await page.setViewportSize({ width: 200, height: 300 });
  // the title is measured again 1 s after the resize; if it is truncated, the tooltip is enabled and marks it as its trigger
  await expect(heading).toHaveAttribute('data-part', 'trigger');
  await page.waitForTimeout(600);
  await expect(page.getByRole('tooltip')).toBeHidden();

  // the pointer has to move over the title to open it
  await heading.hover({ position: { x: 15, y: 5 } });
  await expect(page.getByRole('tooltip')).toBeVisible();
});
