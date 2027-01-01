import type { Locator } from '@playwright/test';

import { expect } from 'playwright/lib';

// Chakra draws its own ring on links. Everything else here gets the one from toolkit/theme/globalCss.ts.
const COLORS = {
  link: { light: 'rgb(26, 32, 44)', dark: 'rgb(226, 232, 240)' },
  other: { light: 'rgb(43, 108, 176)', dark: 'rgb(99, 179, 237)' },
};

interface Options {
  type?: keyof typeof COLORS;
  // An inset ring is not clipped by a parent with hidden overflow.
  inset?: boolean;
}

// Checks how a focused element shows keyboard focus.
export const expectFocusRing = async(locator: Locator, { type = 'other', inset = false }: Options = {}) => {
  const colorMode = await locator.evaluate((node) => node.ownerDocument.documentElement.classList.contains('dark') ? 'dark' : 'light');
  await expect(locator).toHaveCSS('outline-style', 'solid');
  await expect(locator).toHaveCSS('outline-width', '2px');
  await expect(locator).toHaveCSS('outline-color', COLORS[type][colorMode]);
  await expect(locator).toHaveCSS('outline-offset', inset ? '-2px' : '2px');
};
