import { Box, Flex, Grid } from '@chakra-ui/react';
import { readFileSync } from 'fs';
import React from 'react';

import * as addressMetadataMock from 'mocks/metadata/address';
import { expectFocusRing } from 'playwright/helpers/focusRing';
import { test, expect } from 'playwright/lib';

import EntityTag from './EntityTag';
import EntityTags from './EntityTags';

test.use({ viewport: { width: 400, height: 300 } });

test('custom name tag +@dark-mode', async({ render }) => {
  const component = await render(<Box w="200px"><EntityTag data={ addressMetadataMock.customNameTag }/></Box>);
  await expect(component).toHaveScreenshot();
});

test('signed-out name tag keeps keyboard focus visible inside the tag row +@dark-mode', async({ render, page }) => {
  const addressHash = '0x1234567890123456789012345678901234567890';
  const component = await render(
    <Box w="200px">
      <EntityTags tags={ [ addressMetadataMock.customNameTag ] } addressHash={ addressHash }/>
    </Box>,
  );

  const updateLink = component.getByRole('link', { name: 'Request an update to Unicorn Uproar' });
  await expect(updateLink).toBeVisible();
  await expect(updateLink).toHaveAttribute(
    'href',
    `/public-tags/submit?submissionType=update&address=${ addressHash }&tagLabel=unicorn-uproar&tagName=Unicorn+Uproar`,
  );

  const nameLink = component.getByRole('link', { name: 'Unicorn Uproar', exact: true });
  await page.keyboard.press('Tab');
  await expect(nameLink).toBeFocused();
  await expectFocusRing(nameLink, { type: 'link', inset: true });
  await page.keyboard.press('Tab');
  await expect(updateLink).toBeFocused();
  await expectFocusRing(updateLink, { type: 'link', inset: true });

  const hitArea = await updateLink.boundingBox();
  expect(hitArea?.width).toBeGreaterThanOrEqual(44);
  expect(hitArea?.height).toBeGreaterThanOrEqual(44);
  await expect(nameLink).toBeVisible();
});

test('the button for more tags keeps keyboard focus visible inside the tag row +@dark-mode', async({ render, page }) => {
  const tags = [ 1, 2, 3, 4 ].map((index) => ({ ...addressMetadataMock.genericTag, slug: `tag-${ index }` }));
  const component = await render(<Box w="380px"><EntityTags tags={ tags }/></Box>);
  const more = component.getByRole('button', { name: /^\+\d/ });
  await page.keyboard.press('Shift');
  await more.focus();
  await expect(more).toBeFocused();
  await expectFocusRing(more, { inset: true });
});

test.describe('touch target +@mobile -@default', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the update action fits next to a long name', async({ render }) => {
    const name = 'A very long public name tag that must shrink';
    const component = await render(
      <EntityTag
        data={{ ...addressMetadataMock.customNameTag, name }}
        addressHash="0x1234567890123456789012345678901234567890"
        maxW="200px"
      />,
    );
    const link = component.getByRole('link', { name: `Request an update to ${ name }` });
    await link.tap({ trial: true });
    const bounds = await link.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(44);
    expect(bounds?.height).toBeGreaterThanOrEqual(44);
    const tag = component.getByRole('link', { name, exact: true });
    const rightEdge = await tag.evaluate((node) => node.getBoundingClientRect().right);
    expect(rightEdge).toBeLessThanOrEqual(bounds?.x ?? 0);
  });
});

test('name tag reserves its constrained width for the update action', async({ render }) => {
  const component = await render(
    <EntityTag
      data={{ ...addressMetadataMock.customNameTag, name: 'A very long public name tag that must shrink' }}
      addressHash="0x1234567890123456789012345678901234567890"
      maxW="120px"
    />,
  );

  const wrapper = component.getByTestId('entity-tag-with-update');
  const bounds = await wrapper.boundingBox();
  expect(bounds?.width).toBeLessThanOrEqual(120);
  const tagLink = await component.getByRole('link', { name: 'A very long public name tag that must shrink', exact: true }).boundingBox();
  const updateLink = await component.getByTestId('public-tag-update-link').boundingBox();
  expect((tagLink?.x ?? 0) + (tagLink?.width ?? 0)).toBeLessThanOrEqual(updateLink?.x ?? 0);
  await expect(component.getByTestId('public-tag-update-link')).toBeVisible();
});

test('a long name fills its slot, and is fitted again when the slot changes +@mobile +@dark-mode', async({ render, page }) => {
  const name = 'A very long public name tag that must shrink';
  const component = await render(
    <Box w="500px">
      <Box data-testid="slot" w="100%"><EntityTag data={{ ...addressMetadataMock.customNameTag, name }} maxW="100%"/></Box>
    </Box>,
  );
  const label = component.getByText(name);
  const getSlotFill = () => label.evaluate((node) => {
    const slotWidth = node.parentElement?.clientWidth ?? 0;
    return node.getBoundingClientRect().width / slotWidth;
  });

  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => label.evaluate((node) => getComputedStyle(node).transform)).toBe('none');

  const renderedWidth = () => label.evaluate((node) => node.getBoundingClientRect().width);
  const initialWidth = await renderedWidth();
  const naturalWidth = await label.evaluate((node) => node.scrollWidth);
  expect(naturalWidth).toBeGreaterThan(200);
  const setLabelWidth = (width: string) => label.evaluate((node, value) => {
    const slot = node.parentElement;
    if (!slot) throw new Error('Missing tag slot');
    slot.style.width = value;
  }, width);
  await setLabelWidth(`${ naturalWidth - 1 }px`);
  await expect.poll(renderedWidth).toBeCloseTo(initialWidth - 1, 1);
  await setLabelWidth('');
  await expect.poll(() => label.evaluate((node) => getComputedStyle(node).transform)).toBe('none');

  await component.getByTestId('slot').evaluate((node) => {
    node.style.width = '120px';
  });
  await expect.poll(() => label.evaluate((node) => getComputedStyle(node).transform)).toContain('0.7');
  await expect.poll(getSlotFill).toBeGreaterThan(0.95);
  expect(await getSlotFill()).toBeLessThanOrEqual(1.01);
});

test('refits a tag when a loaded font widens the text +@mobile', async({ render, page }) => {
  const name = 'W'.repeat(20);
  const component = await render(
    <Box w="300px"><EntityTag data={{ ...addressMetadataMock.customNameTag, name }} maxW="100%"/></Box>,
  );
  const label = component.getByText(name);
  const width = await label.evaluate((node) => {
    if (!node.parentElement) throw new Error('Missing tag slot');
    node.style.font = '500 14px TagFont, monospace';
    node.parentElement.style.width = '200px';
    return node.scrollWidth;
  });
  expect(width).toBeLessThan(200);
  const transform = () => label.evaluate((node) => getComputedStyle(node).transform);
  await expect.poll(transform).toBe('none');
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

  // Load the test suite's Poppins face only after the fallback has been measured.
  await page.addStyleTag({ content: readFileSync('./playwright/fonts.css', 'utf8').replaceAll('Poppins', 'TagFont') });
  await page.evaluate(async() => {
    await document.fonts.load('500 14px TagFont');
  });
  await expect.poll(transform).not.toBe('none');
  expect(await label.evaluate((node) => node.scrollWidth)).toBeGreaterThan(200);
  await expect.poll(() => label.evaluate((node) => node.getBoundingClientRect().width)).toBeCloseTo(200, 0);
});

test('fitting a name settles, and does not change its own slot', async({ render, page }) => {
  const names = [
    'Vault',
    'A long public name',
    'A very long public name tag that must shrink',
    'A very long public name tag that does not fit at all in any of these slots',
  ];
  const component = await render(
    <Box w="700px">
      { names.map((name) => {
        const tag = <EntityTag data={{ ...addressMetadataMock.customNameTag, name }} maxW="100%"/>;
        return (
          <Box key={ name }>
            { [ 90, 120, 160, 200, 250 ].map((width) => <Box key={ width } w={ `${ width }px` }>{ tag }</Box>) }
            <Box display="inline-block" maxW="200px">{ tag }</Box>
            <Flex w="200px"><Box minW={ 0 }>{ tag }</Box><Box flexShrink={ 0 }>Balance</Box></Flex>
            <Grid w="200px" templateColumns="auto auto">{ tag }<Box>Balance</Box></Grid>
            <Box as="table" w="200px"><tbody><tr><td>{ tag }</td><td>Balance</td></tr></tbody></Box>
          </Box>
        );
      }) }
    </Box>,
  );

  await page.evaluate(() => document.fonts.ready);

  // Resizing schedules the next measurement on an animation frame. A feedback loop never settles.
  const countChanges = () => component.evaluate(async(node) => {
    let count = 0;
    const mutations = new MutationObserver((records) => {
      count += records.length;
    });
    mutations.observe(node, { attributes: true, subtree: true });
    for (let frame = 0; frame < 12; frame++) {
      await new Promise<number>((resolve) => window.requestAnimationFrame(resolve));
    }
    mutations.disconnect();
    return count;
  });
  await expect.poll(countChanges).toBe(0);
  expect(await page.pageErrors()).toEqual([]);
});

test('name tag hides the update action when accounts are disabled', async({ render, mockEnvs }) => {
  await mockEnvs([
    [ 'NEXT_PUBLIC_IS_ACCOUNT_SUPPORTED', 'false' ],
  ]);

  const component = await render(
    <EntityTag
      data={ addressMetadataMock.customNameTag }
      addressHash="0x1234567890123456789012345678901234567890"
    />,
  );

  await expect(component.getByTestId('public-tag-update-link')).toHaveCount(0);
});

test('cex deposit tag', async({ render }) => {
  const component = await render(
    <Box w="200px">
      <EntityTag data={ addressMetadataMock.cexDepositTag } addressHash="0x1234567890123456789012345678901234567890"/>
    </Box>,
  );
  await expect(component).toHaveScreenshot();
});

test('warpcast tag', async({ render }) => {
  const component = await render(<Box w="200px"><EntityTag data={ addressMetadataMock.warpcastTag }/></Box>);
  await expect(component).toHaveScreenshot();
});

test('generic tag +@dark-mode', async({ render }) => {
  const component = await render(<Box w="200px"><EntityTag data={ addressMetadataMock.genericTag }/></Box>);
  await expect(component).toHaveScreenshot();
});

test('protocol tag +@dark-mode', async({ render }) => {
  const component = await render(<Box w="200px"><EntityTag data={ addressMetadataMock.protocolTag }/></Box>);
  await expect(component).toHaveScreenshot();
});

test('tag with link and long name +@dark-mode', async({ render }) => {
  const component = await render(<EntityTag data={ addressMetadataMock.infoTagWithLink } maxW="300px"/>);
  await expect(component).toHaveScreenshot({ maxDiffPixels: 30 });
});

test('tag with tooltip +@dark-mode', async({ render, page, mockAssetResponse }) => {
  await mockAssetResponse(addressMetadataMock.tagWithTooltip.meta?.tooltipIcon as string, './playwright/mocks/image_s.jpg');
  await mockAssetResponse(addressMetadataMock.tagWithTooltip.meta?.tooltipAttributionIcon as string, './playwright/mocks/image_md.jpg');
  const component = await render(<EntityTag data={ addressMetadataMock.tagWithTooltip }/>);
  await component.getByText('BlockscoutHeroes').hover();
  await page.getByText('Blockscout team member').waitFor({ state: 'visible' });
  await expect(page).toHaveScreenshot();
});
