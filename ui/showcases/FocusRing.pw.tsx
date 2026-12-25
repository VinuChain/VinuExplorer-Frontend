import { Box } from '@chakra-ui/react';
import React from 'react';

import { test, expect } from 'playwright/lib';
import { Button } from 'toolkit/chakra/button';
import { Link } from 'toolkit/chakra/link';

// WCAG 2.4.7 Focus Visible (AA). axe does not evaluate focus styles, so this asserts
// the computed focus indicator after a real Tab press.
test('keyboard focus is visible on a button, a link and an unstyled element +@dark-mode', async({ render, page }) => {
  const component = await render(
    <div>
      <Button>Press me</Button>
      <Link href="https://example.com">A link</Link>
      <Box tabIndex={ 0 }>Plain text</Box>
    </div>,
  );

  for (const element of [ component.getByRole('button'), component.getByRole('link'), component.getByText('Plain text') ]) {
    await page.keyboard.press('Tab');
    await expect(element).toBeFocused();
    await expect(element).toHaveCSS('outline-style', 'solid');
    await expect(element).toHaveCSS('outline-width', '2px');
  }
});
