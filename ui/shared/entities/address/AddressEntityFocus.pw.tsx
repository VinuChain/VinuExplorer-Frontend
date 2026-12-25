import { Box } from '@chakra-ui/react';
import type { Page } from '@playwright/test';
import React from 'react';

import * as addressMock from 'mocks/address/address';
import { test, expect } from 'playwright/lib';

import AddressEntity from './AddressEntity';

// longer than any open or close delay
const SETTLE_MS = 600;
// keeps the names clear of the page corner, where a tooltip is drawn for a moment before it gets its position
const SPACE_ABOVE = 80;

const NAME = addressMock.validator.name as string;
const IMPLEMENTATION_NAME = addressMock.contract.implementations?.[0].name as string;

const getLink = (page: Page, name: string) => page.getByRole('link', { name });
const getNextButton = (page: Page) => page.getByRole('button', { name: 'Next' });
const getTooltip = (page: Page) => page.getByRole('tooltip');

// a new page starts with the pointer in its corner; keep it away from the content
test.beforeEach(({ page }) => page.mouse.move(1000, 600));

test.describe('a name', () => {
  test('hover shows the name and the address', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.validator }/></Box>);

    await getLink(page, NAME).hover();
    await expect(getTooltip(page)).toBeVisible();
    await expect(getTooltip(page)).toContainText(NAME);
    await expect(getTooltip(page)).toContainText(addressMock.hash);
  });

  test('keyboard focus shows the same as hover', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.validator }/></Box>);

    await page.keyboard.press('Tab');
    await expect(getLink(page, NAME)).toBeFocused();
    await expect(getTooltip(page)).toBeVisible();
    await expect(getTooltip(page)).toContainText(NAME);
    await expect(getTooltip(page)).toContainText(addressMock.hash);
  });

  test('a screen reader gets the address with the link', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.validator }/></Box>);

    await page.keyboard.press('Tab');
    await expect(getLink(page, NAME)).toHaveAccessibleDescription(`${ NAME } ${ addressMock.hash }`);
    await page.keyboard.press('Tab');
    await expect(getLink(page, NAME)).toHaveAccessibleDescription('');
  });

  test('Escape closes the tooltip and keeps the focus', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.validator }/></Box>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(getTooltip(page)).toBeHidden();
    await expect(getLink(page, NAME)).toBeFocused();
  });

  test('leaving the link closes the tooltip', async({ render, page }) => {
    await render(
      <Box pt={ `${ SPACE_ABOVE }px` }>
        <AddressEntity address={ addressMock.validator } noCopy/>
        <button>Next</button>
      </Box>,
    );

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(getNextButton(page)).toBeFocused();
    await expect(getTooltip(page)).toBeHidden();
  });

  test('the tooltip stays open when the page scrolls to the link', async({ render, page }) => {
    await render(
      <Box>
        <button>First</button>
        <Box h="2000px"/>
        <AddressEntity address={ addressMock.validator } noCopy/>
        <Box h="2000px"/>
      </Box>,
    );

    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'First' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(getLink(page, NAME)).toBeFocused();
    await expect(getLink(page, NAME)).toBeInViewport();
    await expect(getTooltip(page)).toBeVisible();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();
  });

  test('without a tooltip stays without it', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.validator } noTooltip/></Box>);

    await page.keyboard.press('Tab');
    await expect(getLink(page, NAME)).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('has two tab stops: the link and the copy button', async({ render, page }) => {
    await render(
      <Box pt={ `${ SPACE_ABOVE }px` }>
        <AddressEntity address={ addressMock.validator }/>
        <button>Next</button>
      </Box>,
    );

    await page.keyboard.press('Tab');
    await expect(getLink(page, NAME)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'copy' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(getNextButton(page)).toBeFocused();
  });
});

test.describe('a proxy contract', () => {
  test('keyboard focus shows its implementation', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.contract }/></Box>);

    await page.keyboard.press('Tab');
    await expect(getLink(page, IMPLEMENTATION_NAME)).toBeFocused();
    await expect(getTooltip(page)).toBeVisible();
    await expect(getTooltip(page)).toContainText(`Implementation (${ IMPLEMENTATION_NAME })`);
  });

  test('without a tooltip stays without it', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.contract } noTooltip/></Box>);

    await getLink(page, IMPLEMENTATION_NAME).hover();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();

    await page.mouse.move(1000, 600);
    await page.keyboard.press('Tab');
    await expect(getLink(page, IMPLEMENTATION_NAME)).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('a press inside the tooltip keeps it open', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.contract }/></Box>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    // the tooltip is already visible while it is in the page corner, before it gets its position below the name
    await expect.poll(async() => (await getTooltip(page).boundingBox())?.y).toBeGreaterThan(SPACE_ABOVE);

    await page.getByText('Proxy contract').click();
    await expect(getLink(page, IMPLEMENTATION_NAME)).not.toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();
  });
});
