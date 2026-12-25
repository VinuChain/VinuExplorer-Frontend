import { Box } from '@chakra-ui/react';
import React from 'react';

import * as addressMetadataMock from 'mocks/metadata/address';
import { test, expect } from 'playwright/lib';

import EntityTag from './EntityTag';

test.use({ viewport: { width: 400, height: 300 } });

test('custom name tag +@dark-mode', async({ render }) => {
  const component = await render(<Box w="200px"><EntityTag data={ addressMetadataMock.customNameTag }/></Box>);
  await expect(component).toHaveScreenshot();
});

test('signed-out mobile name tag exposes a keyboard-accessible adjacent update link', async({ render }) => {
  const addressHash = '0x1234567890123456789012345678901234567890';
  const component = await render(
    <Box w="200px">
      <EntityTag data={ addressMetadataMock.customNameTag } addressHash={ addressHash }/>
    </Box>,
  );

  const updateLink = component.getByRole('link', { name: 'Request an update to Unicorn Uproar' });
  await expect(updateLink).toBeVisible();
  await expect(updateLink).toHaveAttribute(
    'href',
    `/public-tags/submit?submissionType=update&address=${ addressHash }&tagLabel=unicorn-uproar&tagName=Unicorn+Uproar`,
  );

  await updateLink.focus();
  await expect(updateLink).toBeFocused();
  const hitArea = await updateLink.boundingBox();
  expect(hitArea?.width).toBeGreaterThanOrEqual(44);
  expect(hitArea?.height).toBeGreaterThanOrEqual(44);
  await expect(component.getByRole('link', { name: 'Unicorn Uproar', exact: true })).toBeVisible();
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

test('a long name fills its slot, and is fitted again when the slot changes', async({ render, page }) => {
  const name = 'A very long public name tag that must shrink';
  const component = await render(
    <Box w="500px">
      <Box data-testid="slot" w="100%"><EntityTag data={{ ...addressMetadataMock.customNameTag, name }}/></Box>
    </Box>,
  );
  const label = component.getByText(name);
  const getSlotFill = () => label.evaluate((node) => {
    const slotWidth = node.parentElement?.clientWidth ?? 0;
    return node.getBoundingClientRect().width / slotWidth;
  });

  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => label.evaluate((node) => getComputedStyle(node).transform)).toBe('none');

  await component.getByTestId('slot').evaluate((node) => {
    node.style.width = '120px';
  });
  await expect.poll(() => label.evaluate((node) => getComputedStyle(node).transform)).toContain('0.7');
  await expect.poll(getSlotFill).toBeGreaterThan(0.95);
  expect(await getSlotFill()).toBeLessThanOrEqual(1.01);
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
