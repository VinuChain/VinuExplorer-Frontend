import { Box } from '@chakra-ui/react';
import React from 'react';

import { test, expect } from 'playwright/lib';
import { Skeleton } from 'toolkit/chakra/skeleton';
import { Tooltip } from 'toolkit/chakra/tooltip';
import { TooltipClickStory, TooltipControlledStory } from 'toolkit/chakra/TooltipClickStory';
import { TruncatedText } from 'toolkit/components/truncation/TruncatedText';

test.use({ viewport: { width: 300, height: 200 } });

const POSITIONER = '.chakra-tooltip__positioner';

// the pointer starts at 0,0 or where the last spec left it, which can be over the component under test
test.beforeEach(async({ page }) => {
  await page.mouse.move(-1, -1);
});

test('opens on the first hover', async({ render, page }) => {
  await render(<Tooltip content="tip text"><button>trigger</button></Tooltip>);
  await expect(page.locator(POSITIONER)).toHaveCount(0);

  await page.getByText('trigger').hover();
  await expect(page.getByText('tip text')).toBeVisible();
});

test('opens on keyboard focus', async({ render, page }) => {
  await render(<Tooltip content="tip text"><button>trigger</button></Tooltip>);

  await page.keyboard.press('Tab');
  await expect(page.getByText('trigger')).toBeFocused();
  await expect(page.getByText('tip text')).toBeVisible();
});

test('controlled open tooltip is mounted without interaction', async({ render, page }) => {
  await render(<Tooltip content="tip text" open><button>trigger</button></Tooltip>);
  await expect(page.getByText('tip text')).toBeVisible();
});

test('first click on the trigger reaches its handler once', async({ render, page }) => {
  await render(<TooltipClickStory/>);

  await page.getByText(/clicks/).click();
  await expect(page.getByText('clicks: 1')).toBeVisible();
});

test('disableOnMobile tooltip stays closed on hover on mobile', async({ render, page }) => {
  await render(<Tooltip content="tip text" disableOnMobile><button>trigger</button></Tooltip>);

  await page.getByText('trigger').hover();
  await page.waitForTimeout(400);
  await expect(page.locator(POSITIONER)).toHaveCount(0);
});

test('disabled tooltip never mounts', async({ render, page }) => {
  await render(<Tooltip content="tip text" disabled><button>trigger</button></Tooltip>);

  await page.getByText('trigger').hover();
  await page.waitForTimeout(400);
  await expect(page.locator(POSITIONER)).toHaveCount(0);
});

test('lazyMount false keeps the content in the DOM before any interaction', async({ render, page }) => {
  await render(<Tooltip content="tip text" lazyMount={ false }><button>trigger</button></Tooltip>);
  await expect(page.locator(POSITIONER)).toHaveCount(1);
  await expect(page.getByText('tip text')).toHaveCount(1);
});

test.describe('touch', () => {
  test.use({ hasTouch: true });

  test('opens on the first tap', async({ render, page }) => {
    await render(<Tooltip content="tip text"><button>trigger</button></Tooltip>);
    await page.getByText('trigger').tap();
    await expect(page.getByText('tip text')).toBeVisible();
  });

  test('disableOnMobile tooltip stays closed on tap', async({ render, page }) => {
    await render(<Tooltip content="tip text" disableOnMobile><button>trigger</button></Tooltip>);

    await page.getByText('trigger').tap();
    await page.waitForTimeout(400);
    await expect(page.locator(POSITIONER)).toHaveCount(0);
  });
});

// dispatchEvent leaves no hover, so only the click can open the tooltip here
test('a click without hover opens the tooltip on mobile', async({ render, page }) => {
  await render(<Tooltip content="tip text"><button>trigger</button></Tooltip>);

  // the first render uses the desktop value of the breakpoint, so a click may come too early to count
  await expect(async() => {
    await page.getByText('trigger').dispatchEvent('click');
    await expect(page.getByText('tip text')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 5_000 });
});

test('controlled tooltip starting closed opens when the caller opens it', async({ render, page }) => {
  await render(<TooltipControlledStory/>);
  await expect(page.locator(POSITIONER)).toHaveCount(0);

  await page.getByText('open it').click();
  await expect(page.getByText('tip text')).toBeVisible();
});

test('leaving right after the first hover does not leave the tooltip open', async({ render, page }) => {
  await render(<Tooltip content="tip text"><button>trigger</button></Tooltip>);

  await page.getByText('trigger').hover();
  await page.mouse.move(250, 180);
  await page.waitForTimeout(600);
  await expect(page.getByText('tip text')).toBeHidden();
});

test('skeleton row keeps its box, loading and idle', async({ render, page }) => {
  await render(
    <Box display="flex" flexDirection="column" gap={ 2 }>
      <Skeleton loading data-testid="loading" w="100px" h="20px"/>
      <Skeleton loading={ false } data-testid="idle" w="100px" h="20px">content</Skeleton>
    </Box>,
  );

  const loading = await page.getByTestId('loading').boundingBox();
  const idle = await page.getByTestId('idle').boundingBox();
  expect(loading).toEqual({ ...loading, width: 100, height: 20 });
  expect(idle).toEqual({ ...idle, width: 100, height: 20 });
});

test('tooltip inside a loading skeleton stays closed when the pointer is over it', async({ render, page }) => {
  await render(
    <Skeleton loading w="100px" h="20px">
      <Tooltip content="tip text"><span>cell</span></Tooltip>
    </Skeleton>,
  );

  // move by coordinates: hover() would wait for the hidden cell to accept pointer events
  const box = await page.getByText('cell').boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move((box?.x ?? 0) + 5, (box?.y ?? 0) + 5);
  await page.waitForTimeout(400);
  await expect(page.locator(POSITIONER)).toHaveCount(0);
});

test('truncated text shows its tooltip on hover only when truncated', async({ render, page }) => {
  await render(
    <Box w="80px" display="flex" flexDirection="column">
      <TruncatedText text="a very long text that does not fit"/>
      <TruncatedText text="short"/>
    </Box>,
  );
  await expect(page.locator(POSITIONER)).toHaveCount(0);

  await page.getByText('short').hover();
  await page.waitForTimeout(400);
  await expect(page.locator(POSITIONER)).toHaveCount(0);

  await page.getByText(/a very long/).hover();
  await expect(page.getByRole('tooltip')).toBeVisible();
});

// the rest of the specs run at 300px, i.e. the mobile branch; cover the desktop one too
test.describe('desktop viewport', () => {
  test.use({ viewport: { width: 1280, height: 300 } });

  test('opens on hover and on descendant focus', async({ render, page }) => {
    await render(
      <Box display="flex" gap={ 4 }>
        <Tooltip content="hover tip"><button>hover me</button></Tooltip>
        <Tooltip content="focus tip"><div><button>inner button</button></div></Tooltip>
      </Box>,
    );

    await page.getByText('hover me').hover();
    await expect(page.getByText('hover tip')).toBeVisible();

    await page.getByText('hover me').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByText('inner button')).toBeFocused();
    await expect(page.getByText('focus tip')).toBeVisible();
  });

  test('disableOnMobile tooltip keeps keyboard focus and opens on desktop', async({ render, page }) => {
    await render(<Tooltip content="tip text" disableOnMobile><button>trigger</button></Tooltip>);

    await page.keyboard.press('Tab');
    await expect(page.getByText('trigger')).toBeFocused();
    await expect(page.getByText('tip text')).toBeVisible();
    await expect(page.getByText('trigger')).toBeFocused();
  });

  // a click is a tap only on mobile, so on desktop it does not force-open the tooltip
  test('a click without hover does not force-open the tooltip on desktop', async({ render, page }) => {
    await render(<Tooltip content="tip text"><button>trigger</button></Tooltip>);

    await page.getByText('trigger').dispatchEvent('click');
    await page.waitForTimeout(600);
    await expect(page.getByText('tip text')).toBeHidden();
  });
});
