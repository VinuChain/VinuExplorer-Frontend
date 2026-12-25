import type { Page } from '@playwright/test';
import React from 'react';

import { getCounts, startCounting } from 'playwright/helpers/focusCounts';
import HydrationStory from 'playwright/HydrationStory';
import { test, expect } from 'playwright/lib';

import LinkTextTooltipStory from './LinkTextTooltipStory';

// longer than any open or close delay
const SETTLE_MS = 600;

const getIcon = (page: Page) => page.getByText('icon', { exact: true });
const getText = (page: Page) => page.getByText('text', { exact: true });
const getLink = (page: Page) => page.getByRole('link');
const getButton = (page: Page, name: 'Add' | 'Remove' | 'Enable' | 'Disable') => page.getByRole('button', { name });
const getTooltip = (page: Page) => page.getByRole('tooltip');
// by the text that it shows: it can also have a hidden one, which describes the link to a screen reader
const getTooltipOf = (page: Page, index: number) => getTooltip(page).filter({
  has: page.getByText(`full text ${ index }`, { exact: true }).filter({ visible: true }),
});

// an event without a press, so the focus stays where it is and nothing else closes the tooltip
const clickWithoutPress = (page: Page, name: Parameters<typeof getButton>[1]) => getButton(page, name).dispatchEvent('click');

// Under Playwright a tooltip stays for 10 seconds after the pointer has left. This gives it the time of the app; call it before the render.
const setCloseDelayOfApp = (page: Page) => page.evaluate(() => {
  const startTimer = window.setTimeout;
  Object.assign(window, {
    setTimeout: (handler: (...args: Array<unknown>) => void, delay?: number, ...args: Array<unknown>) => (
      startTimer(() => handler(...args), delay === 10_000 ? 100 : delay)
    ),
  });
});

// the page itself sends the events to the first text, so the browser adds none of its own; an event is written as "<pointer type> <action>"
const sendEvents = (page: Page, events: Array<string>) => getText(page).first().evaluate((text, list) => {
  list.forEach((event) => {
    const [ pointerType, action ] = event.split(' ');
    text.dispatchEvent(new PointerEvent(`pointer${ action }`, { bubbles: true, pointerType }));
  });
}, events);

// so little that a mouse on the text stays on it
const scrollPage = async(page: Page) => {
  await page.evaluate(() => {
    document.body.style.paddingBottom = '2000px';
    window.scrollBy(0, 4);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
};

// counts the moments when the link names an element that is not in the page; call it before the render
const startWatchingDescription = (page: Page) => page.evaluate(() => {
  const moments = { described: 0, broken: 0 };
  Object.assign(window, { moments });

  new MutationObserver(() => {
    const ids = document.querySelector('a')?.getAttribute('aria-describedby')?.split(' ') ?? [];
    moments.described += ids.length > 0 ? 1 : 0;
    moments.broken += ids.some((id) => !document.getElementById(id)) ? 1 : 0;
  }).observe(document.body, { attributes: true, childList: true, subtree: true });
});

const expectDescriptionWasNeverBroken = async(page: Page) => {
  const moments = await page.evaluate(() => (window as unknown as { moments: { described: number; broken: number } }).moments);
  expect(moments.described).toBeGreaterThan(0);
  expect(moments.broken).toBe(0);
};

test.describe('mouse and keyboard', () => {
  // a new page starts with the pointer in its corner; keep it away from the content
  test.beforeEach(({ page }) => page.mouse.move(1000, 600));

  test('a click on the link does not open the tooltip of its text', async({ render, page }) => {
    await render(<LinkTextTooltipStory/>);

    await getIcon(page).click();
    await expect(page.getByRole('link')).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });

  test('hundreds of texts share one listener, and none is measured before its link gets the focus', async({ render, page }) => {
    await startCounting(page);
    await render(<LinkTextTooltipStory count={ 300 }/>);
    await expect(page.getByRole('link')).toHaveCount(300);

    await expect.poll(() => getCounts(page)).toEqual({ listeners: 1, layoutReads: 0 });
    // and it stays like this
    await page.waitForTimeout(SETTLE_MS);
    expect(await getCounts(page)).toEqual({ listeners: 1, layoutReads: 0 });

    await page.keyboard.press('Tab');
    await expect(getTooltipOf(page, 0)).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(getTooltipOf(page, 1)).toBeVisible();
    await expect(getTooltipOf(page, 0)).toBeHidden();
    expect((await getCounts(page)).listeners).toBe(1);
  });

  test('a link that got the keyboard focus before the scripts of the page have run opens the tooltip of its text', async({ render, page }) => {
    await render(<HydrationStory><LinkTextTooltipStory/></HydrationStory>);
    await expect(getLink(page)).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(getLink(page)).toBeFocused();
    // like `clickWithoutPress`
    await page.getByRole('button', { name: 'Hydrate' }).dispatchEvent('click');
    await expect(getTooltip(page)).toBeVisible();
    await expect(getLink(page)).toBeFocused();
    await expect(getLink(page)).toHaveAccessibleDescription('full text 0');
  });

  test.describe('a text that comes when the link already has the focus', () => {
    test('opens its tooltip if the focus came from the keyboard', async({ render, page }) => {
      await render(<LinkTextTooltipStory textComesLater/>);
      await expect(getLink(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await clickWithoutPress(page, 'Add');
      await expect(getText(page)).toBeVisible();
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toBeFocused();
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');

      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });

    test('has no tooltip if the focus came from a click', async({ render, page }) => {
      await render(<LinkTextTooltipStory textComesLater/>);

      await getIcon(page).click();
      await expect(getLink(page)).toBeFocused();
      await clickWithoutPress(page, 'Add');
      await expect(getText(page)).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getLink(page)).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });

    test('has no tooltip if the focus has moved on', async({ render, page }) => {
      await render(<LinkTextTooltipStory textComesLater/>);
      await expect(getLink(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Add')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(getText(page)).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeHidden();
    });

    test('does not open its tooltip again after Escape', async({ render, page }) => {
      await render(<LinkTextTooltipStory textComesLater/>);
      await expect(getLink(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await clickWithoutPress(page, 'Add');
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(getTooltip(page)).toBeHidden();

      await clickWithoutPress(page, 'Remove');
      await clickWithoutPress(page, 'Add');
      await expect(getText(page)).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeHidden();

      await clickWithoutPress(page, 'Disable');
      await clickWithoutPress(page, 'Enable');
      await expect(getButton(page, 'Disable')).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getLink(page)).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });
  });

  test.describe('when the page scrolls', () => {
    test('a tooltip that a mouse has opened closes', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory/>);

      await getText(page).hover();
      await expect(getTooltip(page)).toBeVisible();
      await scrollPage(page);
      await expect(getTooltip(page)).toBeHidden();
    });

    test('a tooltip that a mouse has opened stays open for the focus that has come later', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory/>);

      await getText(page).hover();
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await scrollPage(page);
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();
    });

    test('a tooltip that the focus has opened closes if the focus has left it to a mouse', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      await sendEvents(page, [ 'mouse over', 'mouse move' ]);
      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      // a tooltip that closes is still visible during its animation
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();
      await scrollPage(page);
      await expect(getTooltip(page)).toBeHidden();
    });
  });

  test.describe('a tooltip that the keyboard focus has opened', () => {
    test('stays open when a mouse passes over the text, and Escape closes it', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      await getText(page).hover();
      await page.mouse.move(1000, 600);
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');

      await page.keyboard.press('Escape');
      await expect(getTooltip(page)).toBeHidden();
      await expect(getLink(page)).toBeFocused();
    });

    test('stays open when the mouse that was there before the focus leaves, until the focus leaves too', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory/>);

      await getText(page).hover();
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');
      await page.mouse.move(1000, 600);
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();

      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });

    test('stays open when the focus comes right after the mouse has left', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory/>);

      await sendEvents(page, [ 'mouse over', 'mouse move' ]);
      await expect(getTooltip(page)).toBeVisible();
      // the page itself times the focus: its timers run in the order they are due, so the focus always comes before the end of the close delay
      await getText(page).evaluate(async(text) => {
        text.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
        await new Promise((resolve) => window.setTimeout(resolve, 50));
        text.closest('a')?.focus();
      });
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');

      await page.keyboard.press('Escape');
      await expect(getTooltip(page)).toBeHidden();
    });

    test('stays open when the focus moves on and the mouse that was there before is still on the text, until the mouse leaves too', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory/>);

      await getText(page).hover();
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(getLink(page)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toHaveAccessibleDescription('');

      await page.mouse.move(1000, 600);
      await expect(getTooltip(page)).toBeHidden();
    });

    test('stays open when the focus moves on and a mouse that has come later is still on the text, until the mouse leaves too', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      await sendEvents(page, [ 'mouse over', 'mouse move' ]);
      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();

      await sendEvents(page, [ 'mouse out' ]);
      await expect(getTooltip(page)).toBeHidden();
    });

    test('closes when the focus moves on and the page has brought the text to a mouse that nobody moves', async({ render, page }) => {
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      await sendEvents(page, [ 'mouse over' ]);
      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });

    test('closes when the focus moves on and Escape has closed it for the mouse before', async({ render, page }) => {
      await render(<LinkTextTooltipStory/>);

      await sendEvents(page, [ 'mouse over', 'mouse move' ]);
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(getTooltip(page)).toBeHidden();

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await expect(getTooltip(page)).toBeHidden();
    });

    test('stays open when the focus moves on and the mouse is inside the tooltip, until the mouse leaves too', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory interactive/>);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      // the tooltip is already visible while it is in the page corner, before it gets its position below the text
      await expect.poll(async() => (await getTooltip(page).boundingBox())?.y).toBeGreaterThan(80);
      await getTooltip(page).hover();
      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();

      await page.mouse.move(1000, 600);
      await expect(getTooltip(page)).toBeHidden();
    });

    test('stays open when a mouse passes over the tooltip, until a press inside has taken the focus', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory interactive/>);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      // the tooltip is already visible while it is in the page corner, before it gets its position below the text
      await expect.poll(async() => (await getTooltip(page).boundingBox())?.y).toBeGreaterThan(80);
      await getTooltip(page).hover();
      await page.mouse.move(1000, 600);
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();

      await getTooltip(page).click();
      await expect(getLink(page)).not.toBeFocused();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();
      await page.mouse.move(1000, 600);
      await expect(getTooltip(page)).toBeHidden();
    });

    test('closes when the mouse goes from the text to another one', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory count={ 2 }/>);

      await page.keyboard.press('Tab');
      await expect(getTooltipOf(page, 0)).toBeVisible();
      await getText(page).first().hover();
      await getText(page).last().hover();
      await expect(getTooltipOf(page, 1)).toBeVisible();
      await expect(getTooltipOf(page, 0)).toBeHidden();
    });

    test('closes when the mouse passes over the text and comes to another one later', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory count={ 2 }/>);

      await page.keyboard.press('Tab');
      await expect(getTooltipOf(page, 0)).toBeVisible();
      await getText(page).first().hover();
      await page.mouse.move(1000, 600);
      await page.waitForTimeout(SETTLE_MS);
      await getText(page).last().hover();
      await expect(getTooltipOf(page, 1)).toBeVisible();
      await expect(getTooltipOf(page, 0)).toBeHidden();
    });

    test('closes when the mouse passes over the text, a finger touches it, and then the mouse comes to another one', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory count={ 2 }/>);

      await page.keyboard.press('Tab');
      await expect(getTooltipOf(page, 0)).toBeVisible();
      await getText(page).first().hover();
      await page.mouse.move(1000, 600);
      await page.waitForTimeout(SETTLE_MS);
      await sendEvents(page, [ 'touch over', 'touch out' ]);
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltipOf(page, 0)).toBeVisible();
      await getText(page).last().hover();
      await expect(getTooltipOf(page, 1)).toBeVisible();
      await expect(getTooltipOf(page, 0)).toBeHidden();
    });

    test('closes when the mouse comes to another one, also if it had left the text while the tooltip was closed', async({ render, page }) => {
      await setCloseDelayOfApp(page);
      await render(<LinkTextTooltipStory count={ 2 }/>);

      await getText(page).first().hover();
      await expect(getTooltipOf(page, 0)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(getTooltipOf(page, 0)).toBeHidden();
      await page.mouse.move(1000, 600);

      await page.keyboard.press('Tab');
      await expect(getTooltipOf(page, 0)).toBeVisible();
      await getText(page).last().hover();
      await expect(getTooltipOf(page, 1)).toBeVisible();
      await expect(getTooltipOf(page, 0)).toBeHidden();
    });
  });

  test.describe('the description of the link', () => {
    test('has the tooltip that the keyboard focus opened, until it closes', async({ render, page }) => {
      await startWatchingDescription(page);
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');

      await page.keyboard.press('Escape');
      await expect(getLink(page)).toHaveAccessibleDescription('');
      await expect(getLink(page)).not.toHaveAttribute('aria-describedby');
      await expect(getTooltip(page)).toBeHidden();
      await expectDescriptionWasNeverBroken(page);
    });

    test('keeps what the link had before', async({ render, page }) => {
      await render(<LinkTextTooltipStory hasOwnDescription/>);

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('own description full text 0');

      await page.keyboard.press('Tab');
      await expect(getButton(page, 'Remove')).toBeFocused();
      await expect(getLink(page)).toHaveAccessibleDescription('own description');
      await expect(getLink(page)).toHaveAttribute('aria-describedby', 'own-description');
    });

    test('loses the tooltip of a text that is removed while it is open', async({ render, page }) => {
      await startWatchingDescription(page);
      await render(<LinkTextTooltipStory hasOwnDescription/>);

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('own description full text 0');

      await clickWithoutPress(page, 'Remove');
      await expect(getText(page)).toBeHidden();
      await expect(getLink(page)).toBeFocused();
      await expect(getLink(page)).toHaveAttribute('aria-describedby', 'own-description');
      await expect(getTooltip(page)).toBeHidden();
      await expectDescriptionWasNeverBroken(page);
    });

    test('does not change when hover opens the tooltip of a link with the focus', async({ render, page }) => {
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getTooltip(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(getTooltip(page)).toBeHidden();

      await getText(page).hover();
      await expect(getTooltip(page)).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getLink(page)).toBeFocused();
      await expect(getLink(page)).toHaveAccessibleDescription('');
    });

    test('has the tooltip that was already open when the focus came', async({ render, page }) => {
      await render(<LinkTextTooltipStory/>);

      await getText(page).hover();
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toHaveAccessibleDescription('');

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');
    });

    test('stays while the pointer comes and goes', async({ render, page }) => {
      await render(<LinkTextTooltipStory/>);

      await page.keyboard.press('Tab');
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');

      // the tooltip starts to close when the pointer leaves the text, and opens again when it is back in time
      await getText(page).hover();
      await page.mouse.move(1000, 600);
      await getText(page).hover();
      await page.waitForTimeout(SETTLE_MS);
      await expect(getTooltip(page)).toBeVisible();
      await expect(getLink(page)).toHaveAccessibleDescription('full text 0');
    });
  });
});

test.describe('touch', () => {
  test.use({ viewport: { width: 300, height: 600 }, hasTouch: true });

  test('a tap on the link does not open the tooltip of its text', async({ render, page }) => {
    await render(<LinkTextTooltipStory/>);

    await getIcon(page).tap();
    await expect(page.getByRole('link')).toBeFocused();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeHidden();
  });
});
