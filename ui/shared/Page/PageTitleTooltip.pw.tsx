import { Box } from '@chakra-ui/react';
import React from 'react';

import { test, expect } from 'playwright/lib';

import PageTitle from './PageTitle';

const TITLE = 'A very long page title that does not fit on one line of any screen '.repeat(4);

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
