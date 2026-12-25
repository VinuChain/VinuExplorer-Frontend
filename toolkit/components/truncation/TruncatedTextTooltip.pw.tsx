import type { Locator, Page } from '@playwright/test';
import React from 'react';

import { test, expect } from 'playwright/lib';

import { TruncatedTextTooltipOwnPropsStory, TruncatedTextTooltipStory } from './TruncatedTextTooltipStory';

const NARROW = { width: 300, height: 200 };
const WIDE = { width: 1200, height: 200 };
const OUTSIDE = { x: 280, y: 180 };
// longer than any open or close delay and than the closing animation
const SETTLE_MS = 600;
// as in the component: the time after a tap in which it takes a mouse for one that the browser has made up
const MADE_UP_MOUSE_TIME = 1_000;

test.use({ viewport: NARROW });

// a new page starts with the pointer in its corner; keep it away from the content
test.beforeEach(({ page }) => page.mouse.move(OUTSIDE.x, OUTSIDE.y));

const getText = (page: Page) => page.getByRole('button', { name: 'a long text' });
const getTooltip = (page: Page) => page.getByRole('tooltip');

const getBox = async(locator: Locator) => {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('Element has no box');
  }
  return box;
};

// the tooltip is already visible while it is in the page corner, before it gets its position below the text
const waitForPosition = (page: Page) => expect.poll(async() => (await getTooltip(page).boundingBox())?.y).toBeGreaterThan(80);

const getPlaceInTooltip = async(page: Page) => {
  await waitForPosition(page);
  const box = await getBox(getTooltip(page));
  return { x: box.x + 12, y: box.y + box.height / 2 };
};

// in one step: the pointer leaves the text and enters the tooltip in the same event, so the speed of the machine does not matter
const moveIntoTooltip = async(page: Page) => {
  const place = await getPlaceInTooltip(page);
  await page.mouse.move(place.x, place.y);
};

// a pen over the text
const getPen = async(page: Page) => {
  const box = await getBox(getText(page));
  const cdp = await page.context().newCDPSession(page);
  const pen = { x: box.x + 5, y: box.y + 5, pointerType: 'pen' as const };
  const moveTo = (place: { x: number; y: number }) => cdp.send('Input.dispatchMouseEvent', { ...pen, ...place, type: 'mouseMoved' });
  const hover = () => moveTo(pen);
  const tap = async() => {
    await hover();
    await cdp.send('Input.dispatchMouseEvent', { ...pen, type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, force: 0.5 });
    await cdp.send('Input.dispatchMouseEvent', { ...pen, type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1 });
  };
  return { hover, moveTo, tap };
};

// The page itself sends these events, so the browser adds no mouse events of its own, as it can do after the moves of a pen.
// React calls "onPointerEnter" for "pointerover" and "onPointerLeave" for "pointerout".
const sendToText = (page: Page, pointerType: 'mouse' | 'pen', events: Array<string>) => getText(page).evaluate((text, args) => {
  args.events.forEach((type) => text.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: args.pointerType })));
}, { pointerType, events });

test('keyboard focus stays on the same element when the tooltip opens', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);
  const element = await getText(page).elementHandle();

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await expect(getText(page)).toBeFocused();
  expect(await element?.evaluate((node) => node.isConnected && node === document.activeElement)).toBe(true);
  await expect(getText(page)).toHaveAccessibleDescription(/full text/);

  await getText(page).blur();
  await expect(getTooltip(page)).toBeHidden();
});

test('text that fits after a resize does not open the tooltip on click', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();
  await getText(page).click({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeHidden();

  await page.setViewportSize(WIDE);
  await getText(page).click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeHidden();

  await page.setViewportSize(NARROW);
  await getText(page).click({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();
});

test('a resize that makes the text fit closes the open tooltip', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();

  await page.setViewportSize(WIDE);
  await expect(getTooltip(page)).toBeHidden();
});

test('Escape closes the tooltip', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(getTooltip(page)).toBeHidden();
  await expect(getText(page)).toBeFocused();
});

test('the pointer can move into an interactive tooltip and back', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();

  await moveIntoTooltip(page);
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
  await expect(getTooltip(page)).toBeHidden();
});

test('an interactive tooltip stays open while the pointer crosses the gap below the text', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();

  // The page itself times the crossing: its timers run in the order they are due,
  // so the 50 ms in the gap always end before the 100 ms close delay, on a slow machine too.
  const stateInGap = await getTooltip(page).evaluate(async(tooltip, text) => {
    const eventInit = { bubbles: true, pointerType: 'mouse' };
    text?.dispatchEvent(new PointerEvent('pointerout', eventInit));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const state = tooltip.getAttribute('data-state');
    tooltip.dispatchEvent(new PointerEvent('pointerover', eventInit));
    return state;
  }, await getText(page).elementHandle());
  expect(stateInGap).toBe('open');

  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();
});

test('a resize right after the pointer has left the text does not keep an interactive tooltip open', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();

  // the resize is sent while the page handles the pointer event, so it always comes before the end of the close delay
  await page.evaluate(() => {
    window.addEventListener('pointerout', () => window.dispatchEvent(new Event('resize')), { once: true });
  });
  await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
  await expect(getTooltip(page)).toBeHidden();
});

test('with nothing focusable after the text, the focus can move into an interactive tooltip and back, leaving both closes it', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();

  await page.keyboard.press('Tab');
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();
  await expect(page.getByRole('link', { name: 'details' })).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await expect(getText(page)).toBeFocused();
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'details' })).toBeFocused();
  await page.getByRole('link', { name: 'details' }).blur();
  await expect(getTooltip(page)).toBeHidden();
});

// the content is at the end of the page, so Tab gets there only after everything that follows the text
test('with a button after the text, Tab moves the focus to the button and closes an interactive tooltip', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive hasButtonAfter/>);

  await page.keyboard.press('Tab');
  await expect(getText(page)).toBeFocused();
  await expect(getTooltip(page)).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'after' })).toBeFocused();
  await expect(getTooltip(page)).toBeHidden();
});

test('with nothing focusable after the text, Escape inside an interactive tooltip closes it and returns the focus to the text', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'details' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(getText(page)).toBeFocused();
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeHidden();
});

test('with nothing focusable after the text, Enter on a link in an interactive tooltip closes it and returns the focus', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'details' })).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#details$/);
  await expect(getText(page)).toBeFocused();
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeHidden();
});

test('Enter on the focused text closes the tooltip and opens it again', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(getTooltip(page)).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(getTooltip(page)).toBeVisible();
  await expect(getText(page)).toBeFocused();
});

test('a pen tap opens the tooltip and leaves it open, the next one closes it', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);
  const box = await getBox(getText(page));
  const cdp = await page.context().newCDPSession(page);
  // a pen hovers over the text before it touches it
  const tapWithPen = async() => {
    const pen = { x: box.x + 5, y: box.y + 5, pointerType: 'pen' as const };
    await cdp.send('Input.dispatchMouseEvent', { ...pen, type: 'mouseMoved' });
    await cdp.send('Input.dispatchMouseEvent', { ...pen, type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, force: 0.5 });
    await cdp.send('Input.dispatchMouseEvent', { ...pen, type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1 });
  };

  await tapWithPen();
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await tapWithPen();
  await expect(getTooltip(page)).toBeHidden();
});

// Chromium makes up mouse events at the place of a pen. In these tests they are sent on purpose, so that they come every time.
test('a pen tap keeps a tooltip open that a mouse event has opened before the press, the next one closes it', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);
  const pen = await getPen(page);

  await pen.hover();
  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();

  await pen.tap();
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  // the pen is lifted and taken away
  await pen.moveTo(OUTSIDE);
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await pen.tap();
  await expect(getTooltip(page)).toBeHidden();
});

[
  { when: 'without a press', events: [ 'pointerout' ] },
  // the pen slides off the text or starts to scroll, so no click follows
  { when: 'during a press', events: [ 'pointerdown', 'pointerout' ] },
].forEach(({ when, events }) => {
  test(`a pen that leaves the text ${ when } closes a tooltip that a mouse event has opened`, async({ render, page }) => {
    await render(<TruncatedTextTooltipStory/>);

    await sendToText(page, 'pen', [ 'pointerover' ]);
    await sendToText(page, 'mouse', [ 'pointerover' ]);
    await expect(getTooltip(page)).toBeVisible();

    await sendToText(page, 'pen', events);
    await expect(getTooltip(page)).toBeHidden();
  });
});

test('a hovering pen can move into an interactive tooltip that a mouse event has opened, leaving it closes it', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);
  const pen = await getPen(page);

  await pen.hover();
  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();

  await pen.moveTo(await getPlaceInTooltip(page));
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await pen.moveTo(OUTSIDE);
  await expect(getTooltip(page)).toBeHidden();
});

// a pen that can't hover leaves as soon as it is lifted, before the click
test('a pen that leaves the text between its lift and the click keeps a tooltip open that a mouse event has opened', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await sendToText(page, 'pen', [ 'pointerover' ]);
  await sendToText(page, 'mouse', [ 'pointerover' ]);
  await expect(getTooltip(page)).toBeVisible();

  await sendToText(page, 'pen', [ 'pointerdown', 'pointerup', 'pointerout' ]);
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  // a click without "detail" would be one from the keyboard
  await getText(page).dispatchEvent('click', { detail: 1 });
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();
});

test('a mouse that enters and leaves the text after a pen tap does not close the tooltip, the next tap does', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);
  const pen = await getPen(page);

  await pen.tap();
  await expect(getTooltip(page)).toBeVisible();
  await getText(page).hover({ position: { x: 5, y: 5 } });
  await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await pen.tap();
  await expect(getTooltip(page)).toBeHidden();
});

test('a mouse event right after the pen tap that closes the tooltip does not open it again', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);
  const pen = await getPen(page);

  await pen.tap();
  await expect(getTooltip(page)).toBeVisible();

  // the page itself sends the event, so it always comes right after the click, on a slow machine too
  await getText(page).evaluate((text) => {
    const enter = () => text.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    text.addEventListener('click', () => window.setTimeout(enter, 50), { once: true });
  });
  await pen.tap();
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeHidden();
});

test('a mouse opens the tooltip again some time after the pen tap that has closed it', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);
  const pen = await getPen(page);

  await pen.tap();
  await expect(getTooltip(page)).toBeVisible();
  await pen.tap();
  await expect(getTooltip(page)).toBeHidden();

  // this wait is the thing being tested: the component must ignore the mouse only for this time
  await page.waitForTimeout(MADE_UP_MOUSE_TIME + 200);

  // the made-up mouse of the browser can be on the text already, so it leaves first: only a mouse that enters opens the tooltip
  await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();
});

test.describe('text with its own props', () => {
  test('its pointer and click handlers are called', async({ render, page }) => {
    await render(<TruncatedTextTooltipOwnPropsStory/>);

    await getText(page).hover({ position: { x: 5, y: 5 } });
    await expect(getTooltip(page)).toBeVisible();
    await expect(page.getByText('events: pointerenter', { exact: true })).toBeVisible();

    await getText(page).click({ position: { x: 5, y: 5 } });
    await expect(getTooltip(page)).toBeHidden();
    await expect(page.getByText('events: pointerenter,click', { exact: true })).toBeVisible();

    await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
    await expect(page.getByText('events: pointerenter,click,pointerleave', { exact: true })).toBeVisible();
  });

  test('its ref is attached once', async({ render, page }) => {
    await render(<TruncatedTextTooltipOwnPropsStory/>);
    await expect(getText(page)).toHaveAttribute('data-attached', '1');

    await getText(page).hover({ position: { x: 5, y: 5 } });
    await expect(getTooltip(page)).toBeVisible();
    await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
    await expect(getTooltip(page)).toBeHidden();
    await expect(getText(page)).toHaveAttribute('data-attached', '1');
  });

  test('its description is joined with the content of the tooltip', async({ render, page }) => {
    await render(<TruncatedTextTooltipOwnPropsStory/>);
    await expect(getText(page)).toHaveAccessibleDescription('own hint');

    await getText(page).hover({ position: { x: 5, y: 5 } });
    await expect(getTooltip(page)).toBeVisible();
    await expect(getText(page)).toHaveAccessibleDescription(/own hint.*full text/);

    await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
    await expect(getText(page)).toHaveAccessibleDescription('own hint');
  });

  test('its id is kept, and the tooltip uses it to get its position', async({ render, page }) => {
    await render(<TruncatedTextTooltipOwnPropsStory/>);

    await getText(page).hover({ position: { x: 5, y: 5 } });
    await expect(getTooltip(page)).toBeVisible();
    await expect(getText(page)).toHaveAttribute('id', 'own-id');
    await waitForPosition(page);
  });

  test('a click inside an interactive tooltip does not reach a clickable parent', async({ render, page }) => {
    await render(<TruncatedTextTooltipOwnPropsStory interactive/>);

    await page.keyboard.press('Tab');
    await expect(getTooltip(page)).toBeVisible();
    await page.getByText('full text').click({ position: { x: 5, y: 5 } });
    await page.getByRole('link', { name: 'details' }).click();
    await expect(getTooltip(page)).toBeHidden();

    // the parent does record a click of its own, and it is the first one
    await page.getByText('own hint').dispatchEvent('click');
    await expect(page.getByText('events: parent', { exact: true })).toBeVisible();
  });
});

test('a press inside an interactive tooltip keeps it open, a followed link closes it', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await page.getByText('full text').click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await page.getByRole('link', { name: 'details' }).click();
  await expect(page).toHaveURL(/#details$/);
  await expect(getTooltip(page)).toBeHidden();
});

test('a tooltip that is not interactive closes when the pointer leaves the text', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory/>);

  await getText(page).hover({ position: { x: 5, y: 5 } });
  await expect(getTooltip(page)).toBeVisible();
  await moveIntoTooltip(page);
  await expect(getTooltip(page)).toBeHidden();
});

test.describe('touch', () => {
  test.use({ hasTouch: true });

  test('one tap opens the tooltip and leaves it open, the next one closes it', async({ render, page }) => {
    await render(<TruncatedTextTooltipStory/>);

    await getText(page).tap();
    await expect(getTooltip(page)).toBeVisible();
    // Chromium sometimes reports right after a tap that the mouse has left the page
    await sendToText(page, 'mouse', [ 'pointerout' ]);
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await getText(page).tap();
    await expect(getTooltip(page)).toBeHidden();
  });

  test('a tap keeps a tooltip open that a mouse has opened, the next one closes it', async({ render, page }) => {
    await render(<TruncatedTextTooltipStory/>);

    await getText(page).hover({ position: { x: 5, y: 5 } });
    await expect(getTooltip(page)).toBeVisible();

    await getText(page).tap();
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await getText(page).tap();
    await expect(getTooltip(page)).toBeHidden();
  });

  test('a tap inside an interactive tooltip keeps it open, a tap outside closes it', async({ render, page }) => {
    await render(<TruncatedTextTooltipStory interactive/>);

    await getText(page).tap();
    await expect(getTooltip(page)).toBeVisible();
    await page.getByText('full text').tap({ position: { x: 5, y: 5 } });
    await page.waitForTimeout(SETTLE_MS);
    await expect(getTooltip(page)).toBeVisible();

    await page.touchscreen.tap(OUTSIDE.x, OUTSIDE.y);
    await expect(getTooltip(page)).toBeHidden();
  });

  // iOS sends no mouse events for a tap on plain content, so the tooltip can't rely on the pointer leaving the text;
  // a touch that has started but not ended sends none in Chromium either
  test('a touch outside closes the tooltip without any mouse event', async({ render, page }) => {
    await render(<TruncatedTextTooltipStory/>);

    await getText(page).hover({ position: { x: 5, y: 5 } });
    await expect(getTooltip(page)).toBeVisible();

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ OUTSIDE ] });
    await expect(getTooltip(page)).toBeHidden();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  });
});
