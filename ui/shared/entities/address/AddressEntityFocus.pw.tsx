import { Box } from '@chakra-ui/react';
import type { Page } from '@playwright/test';
import React from 'react';

import { AddressHighlightProvider } from 'lib/contexts/addressHighlight';
import * as addressMock from 'mocks/address/address';
import * as implementationsMock from 'mocks/address/implementations';
import * as metadataMock from 'mocks/metadata/address';
import { test, expect } from 'playwright/lib';

import AddressEntity from './AddressEntity';

// longer than any open or close delay
const SETTLE_MS = 600;
// keeps the names clear of the page corner, where a tooltip is drawn for a moment before it gets its position
const SPACE_ABOVE = 80;

const NAME = addressMock.validator.name as string;
const IMPLEMENTATION_NAME = addressMock.contract.implementations?.[0].name as string;

const LONG_NAME = 'AnImplementationNameThatIsTooLongForItsPlace';
const NARROW_WIDTH = '150px';
// the element of a cut text is wider than what is visible of it, so its center can be outside
const AT_START = { position: { x: 5, y: 5 } };

const getLink = (page: Page, name: string) => page.getByRole('link', { name });
const getNextButton = (page: Page) => page.getByRole('button', { name: 'Next' });
const getTooltip = (page: Page) => page.getByRole('tooltip');

// While the link has the focus, the tooltip also has a hidden text, which describes the link to a screen reader.
// Playwright finds hidden text too, so a test of what the tooltip shows has to leave it out.
const SHOWN = { useInnerText: true };

const getCutText = (page: Page, text: string) => getLink(page, text).getByText(text, { exact: true });

const isCut = (page: Page, text: string) => getCutText(page, text).evaluate(({ parentElement }) => (
  Boolean(parentElement && parentElement.scrollWidth > parentElement.clientWidth)
));

// keeps the text of every tooltip that comes into the page, also of one that is there only for a moment; call it before the render
const startWatchingTooltips = (page: Page) => page.evaluate(() => {
  const tooltips: Array<string> = [];
  Object.assign(window, { tooltips });

  new MutationObserver(() => {
    document.querySelectorAll('[role=tooltip]').forEach(({ textContent }) => tooltips.push(textContent ?? ''));
  }).observe(document.body, { childList: true, subtree: true });
});

const getTooltipsWithoutProxy = (page: Page) => page.evaluate(() => (
  (window as unknown as { tooltips: Array<string> }).tooltips.filter((text) => !text.includes('Proxy contract'))
));

// a new page starts with the pointer in its corner; keep it away from the content
test.beforeEach(({ page }) => page.mouse.move(1000, 600));

test.describe('a name', () => {
  test('hover shows the name and the address', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.validator }/></Box>);

    await getLink(page, NAME).hover();
    await expect(getTooltip(page)).toBeVisible();
    await expect(getTooltip(page)).toContainText(NAME, SHOWN);
    await expect(getTooltip(page)).toContainText(addressMock.hash, SHOWN);
  });

  test('keyboard focus shows the same as hover', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.validator }/></Box>);

    await page.keyboard.press('Tab');
    await expect(getLink(page, NAME)).toBeFocused();
    await expect(getTooltip(page)).toBeVisible();
    await expect(getTooltip(page)).toContainText(NAME, SHOWN);
    await expect(getTooltip(page)).toContainText(addressMock.hash, SHOWN);
  });

  test('a screen reader gets the address with the link', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.validator }/></Box>);

    await page.keyboard.press('Tab');
    // the name of the link is the name of the address already
    await expect(getLink(page, NAME)).toHaveAccessibleDescription(addressMock.hash);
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
    await expect(getTooltip(page)).toContainText(`Implementation (${ IMPLEMENTATION_NAME })`, SHOWN);
  });

  test('a screen reader gets one sentence with the full addresses', async({ render, page }) => {
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ addressMock.contract }/></Box>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await expect(getLink(page, IMPLEMENTATION_NAME)).toHaveAccessibleDescription(
      `Proxy contract ${ addressMock.contract.name } ${ addressMock.hash }, ` +
      `implementation: ${ IMPLEMENTATION_NAME } ${ addressMock.contract.implementations?.[0].address_hash }`,
    );
    await page.keyboard.press('Tab');
    await expect(getLink(page, IMPLEMENTATION_NAME)).toHaveAccessibleDescription('');
  });

  test('a screen reader gets every implementation, and not the name that the link shows', async({ render, page }) => {
    const [ first, second ] = implementationsMock.multiple;
    const address = { ...addressMock.contract, implementations: [ first, second ] };
    await render(<Box pt={ `${ SPACE_ABOVE }px` }><AddressEntity address={ address }/></Box>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await expect(getLink(page, addressMock.contract.name as string)).toHaveAccessibleDescription(
      `Proxy contract ${ addressMock.hash }, implementations: ${ first.address_hash }, ${ second.name } ${ second.address_hash }`,
    );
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

    await getTooltip(page).getByText('Proxy contract').filter({ visible: true }).click();
    await expect(getLink(page, IMPLEMENTATION_NAME)).not.toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();
  });

  test.describe('with a cut name', () => {
    const address = {
      ...addressMock.contract,
      implementations: [ { address_hash: addressMock.contract.implementations?.[0].address_hash as string, name: LONG_NAME } ],
    };

    // inside the highlight context the tooltip of a cut text is interactive too
    test('hover shows only the tooltip of the proxy', async({ render, page }) => {
      await startWatchingTooltips(page);
      await render(
        <AddressHighlightProvider>
          <Box pt={ `${ SPACE_ABOVE }px` } w={ NARROW_WIDTH }><AddressEntity address={ address }/></Box>
        </AddressHighlightProvider>,
      );
      await expect.poll(() => isCut(page, LONG_NAME)).toBe(true);

      await getCutText(page, LONG_NAME).hover(AT_START);
      await page.waitForTimeout(SETTLE_MS);
      expect(await getTooltipsWithoutProxy(page)).toEqual([]);
      await expect(getTooltip(page)).toContainText(`Implementation (${ LONG_NAME })`, SHOWN);
    });

    test('hover leaves the tooltip open that the keyboard focus has opened', async({ render, page }) => {
      await startWatchingTooltips(page);
      await render(
        <AddressHighlightProvider>
          <Box pt={ `${ SPACE_ABOVE }px` } w={ NARROW_WIDTH }><AddressEntity address={ address }/></Box>
        </AddressHighlightProvider>,
      );
      await expect.poll(() => isCut(page, LONG_NAME)).toBe(true);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toContainText(`Implementation (${ LONG_NAME })`, SHOWN);
      await getCutText(page, LONG_NAME).hover(AT_START);
      await page.waitForTimeout(SETTLE_MS);
      expect(await getTooltipsWithoutProxy(page)).toEqual([]);
      await expect(getTooltip(page)).toBeVisible();
    });

    test('without a tooltip stays without it', async({ render, page }) => {
      await render(<Box pt={ `${ SPACE_ABOVE }px` } w={ NARROW_WIDTH }><AddressEntity address={ address } noTooltip/></Box>);
      await expect.poll(() => isCut(page, LONG_NAME)).toBe(true);

      await getCutText(page, LONG_NAME).hover(AT_START);
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeHidden();

      await page.mouse.move(1000, 600);
      await page.keyboard.press('Tab');
      await expect(getLink(page, LONG_NAME)).toBeFocused();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeHidden();
    });

    test('the tooltip shows all of a name tag', async({ render, page }) => {
      const longTag = 'a name tag that is too long for its place';
      const metadata = { reputation: 1, tags: [ { ...metadataMock.nameTag, name: longTag } ] };
      await render(<Box pt={ `${ SPACE_ABOVE }px` } w={ NARROW_WIDTH }><AddressEntity address={{ ...addressMock.contract, metadata }}/></Box>);
      await expect.poll(() => isCut(page, longTag)).toBe(true);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toContainText('Proxy contract', SHOWN);
      await expect(getTooltip(page)).toContainText(longTag, SHOWN);
    });
  });
});
