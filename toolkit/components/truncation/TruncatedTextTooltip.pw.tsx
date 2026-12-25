import type { Locator, Page } from '@playwright/test';
import React from 'react';

import { test, expect } from 'playwright/lib';

import { TruncatedTextTooltipOwnPropsStory, TruncatedTextTooltipStory } from './TruncatedTextTooltipStory';

const NARROW = { width: 300, height: 200 };
const WIDE = { width: 1200, height: 200 };
const OUTSIDE = { x: 280, y: 180 };
// longer than any open or close delay and than the closing animation
const SETTLE_MS = 600;
// as in the component: the time after a pen or a finger in which it takes a mouse for one that the browser has made up
const MADE_UP_MOUSE_TIME = 1_000;
// longer than the component lets a press count that never ends, and than the time after it in which it ignores the mouse
const LATER_MS = 62_000;

test.use({ viewport: NARROW });

// a new page starts with the pointer in its corner; keep it away from the content
test.beforeEach(({ page }) => page.mouse.move(OUTSIDE.x, OUTSIDE.y));

const getText = (page: Page) => page.getByText('a long text');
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

// The page itself sends these events to the text, so they always come in this order, and the browser adds none of its own.
// An event is written as "<pointer> <action>", and "wait" is a pause. "outside" after an event sends it to the page instead of the text.
// "later" gives it a later time stamp: the component compares only the time stamps of events, so nobody has to wait.
// "focus" goes to the link if the text is in one, "blur" takes the focus away again, and "escape" is the key.
// React calls "onPointerEnter" for "over" and "onPointerLeave" for "out".
const sendEvents = (page: Page, events: Array<string>) => getText(page).evaluate(async(text, args) => {
  for (const event of args.events) {
    const [ pointer, action, extra ] = event.split(' ');
    if (event === 'focus') {
      (text.closest('a') ?? text).focus();
    } else if (event === 'blur') {
      (document.activeElement as HTMLElement).blur();
    } else if (event === 'escape') {
      text.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    } else if (event !== 'wait') {
      const type = action === 'click' ? action : `pointer${ action }`;
      const pointerType = pointer === 'finger' ? 'touch' : pointer;
      // a click without "detail" would be one from the keyboard
      const pointerEvent = new PointerEvent(type, { bubbles: true, pointerType, detail: 1 });
      if (extra === 'later') {
        Object.defineProperty(pointerEvent, 'timeStamp', { value: pointerEvent.timeStamp + args.laterMs });
      }
      (extra === 'outside' ? document.body : text).dispatchEvent(pointerEvent);
    }
    // A browser sends every event on its own, so React can render after each of them.
    // The timers of a page run in the order they are due, so the next event always comes before the end of the 100 ms close delay.
    await new Promise((resolve) => window.setTimeout(resolve, event === 'wait' ? args.waitMs : 10));
  }
}, { events, waitMs: SETTLE_MS, laterMs: LATER_MS });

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

const START_EVENTS = {
  closed: [],
  'opened by a hover': [ 'mouse over' ],
  // the first click closes what the hover has opened; the closing animation ends before the second one
  'opened by a mouse click': [ 'mouse over', 'mouse down', 'mouse up', 'mouse click', 'wait', 'mouse down', 'mouse up', 'mouse click' ],
  'opened by a tap': [ 'finger over', 'finger down', 'finger up', 'finger out', 'finger click' ],
  'opened by the focus': [ 'focus' ],
  'opened by the focus after Escape has closed it for the mouse': [ 'mouse over', 'wait', 'escape', 'wait', 'focus' ],
};

interface PointerCase {
  start: keyof typeof START_EVENTS;
  name: string;
  events: Array<string>;
  isOpen: boolean;
  // only if the result is another one when the text is in a link
  isOpenInLink?: boolean;
  interactive?: boolean;
}

// How a pen, a finger and a mouse work together. A pen that can't hover and a finger leave the text before the click of their tap.
// The mouse is a real one that rests on the text, or one that the browser has made up: the component can't tell them apart.
// Left out: a hover of a finger or of a pen that can't hover, their press elsewhere while the tooltip is closed (the text gets no events),
// "pointercancel" and scrolling (the component sees only that the pointer leaves), and what runs the same code as a case below or another test.
const POINTER_CASES: Array<PointerCase> = [
  {
    start: 'closed',
    name: 'a pen hovers',
    events: [ 'pen over' ],
    isOpen: false,
  },
  {
    start: 'closed',
    name: 'the mouse enters while a finger is held down',
    events: [ 'finger over', 'finger down', 'wait', 'wait', 'mouse over' ],
    isOpen: false,
  },
  {
    start: 'closed',
    name: 'the mouse enters right after a finger has been lifted without a click',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out', 'mouse over' ],
    isOpen: false,
  },
  {
    start: 'closed',
    name: 'the mouse enters some time after a finger has been lifted without a click',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out', 'wait', 'wait', 'mouse over' ],
    isOpen: true,
  },
  {
    start: 'closed',
    name: 'the mouse enters more than a minute after a pen press that has never ended',
    events: [ 'pen over', 'pen down', 'mouse over later' ],
    isOpen: true,
  },
  {
    start: 'closed',
    name: 'the mouse enters during a pen tap and leaves after it',
    events: [ 'pen over', 'pen down', 'mouse over', 'pen up', 'pen out', 'pen click', 'mouse out' ],
    isOpen: true,
    isOpenInLink: false,
  },
  {
    start: 'opened by a hover',
    name: 'a pen hovers and leaves',
    events: [ 'pen over', 'pen out' ],
    isOpen: false,
  },
  {
    start: 'opened by a hover',
    name: 'a pen leaves and comes back at once',
    events: [ 'pen over', 'pen out', 'pen over' ],
    isOpen: true,
  },
  {
    start: 'opened by a hover',
    name: 'a pen presses and slides off',
    events: [ 'pen over', 'pen down', 'pen out' ],
    isOpen: false,
  },
  {
    start: 'opened by a hover',
    name: 'a pen press gives the text the focus and makes no click',
    events: [ 'pen over', 'pen down', 'focus', 'pen up', 'pen out' ],
    isOpen: false,
  },
  {
    start: 'opened by a hover',
    name: 'the text gets the focus, then a pen hovers and leaves',
    events: [ 'focus', 'pen over', 'pen out' ],
    isOpen: false,
    isOpenInLink: true,
  },
  {
    start: 'opened by a hover',
    name: 'a pen presses outside and is lifted on the text',
    events: [ 'pen down outside', 'pen over', 'pen up' ],
    isOpen: false,
  },
  {
    start: 'opened by a hover',
    name: 'the mouse leaves during a pen tap',
    events: [ 'pen over', 'pen down', 'mouse out', 'wait', 'pen up', 'pen out', 'pen click' ],
    isOpen: true,
    isOpenInLink: false,
  },
  {
    start: 'opened by a hover',
    name: 'a finger is lifted without a click, the mouse stays',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out' ],
    isOpen: true,
  },
  {
    start: 'opened by a hover',
    name: 'a finger is lifted without a click, then the mouse leaves',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out', 'mouse out' ],
    isOpen: false,
  },
  {
    start: 'opened by a hover',
    name: 'a finger taps, then the mouse leaves',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out', 'finger click', 'mouse out' ],
    isOpen: true,
    isOpenInLink: false,
  },
  {
    start: 'opened by a mouse click',
    name: 'the mouse leaves',
    events: [ 'mouse out' ],
    isOpen: false,
  },
  {
    start: 'opened by a mouse click',
    name: 'a pen hovers and leaves',
    events: [ 'pen over', 'pen out' ],
    isOpen: false,
  },
  {
    start: 'opened by a mouse click',
    name: 'the mouse leaves an interactive one, a pen enters at once and leaves too',
    events: [ 'mouse out', 'pen over', 'pen out' ],
    isOpen: false,
    interactive: true,
  },
  {
    start: 'opened by a mouse click',
    name: 'a pen taps, then the mouse leaves',
    events: [ 'pen over', 'pen down', 'pen up', 'pen out', 'pen click', 'mouse out' ],
    isOpen: true,
  },
  {
    start: 'opened by a mouse click',
    name: 'a finger taps, then the mouse leaves',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out', 'finger click', 'mouse out' ],
    isOpen: true,
  },
  {
    start: 'opened by a tap',
    name: 'a pen hovers and leaves',
    events: [ 'pen over', 'pen out' ],
    isOpen: true,
  },
  {
    start: 'opened by a tap',
    name: 'a finger is lifted without a click',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out' ],
    isOpen: true,
  },
  {
    start: 'opened by a tap',
    name: 'the mouse leaves during the next tap',
    events: [ 'finger over', 'finger down', 'mouse out', 'finger up', 'finger out', 'finger click' ],
    isOpen: false,
  },
  {
    start: 'opened by a tap',
    name: 'the mouse clicks',
    events: [ 'mouse over', 'mouse down', 'mouse up', 'mouse click' ],
    isOpen: false,
  },
  {
    start: 'opened by the focus',
    name: 'a pen is lifted without a click',
    events: [ 'pen over', 'pen down', 'pen up', 'pen out' ],
    isOpen: true,
  },
  {
    start: 'opened by the focus',
    name: 'a finger taps',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out', 'finger click' ],
    isOpen: false,
  },
  {
    start: 'opened by the focus',
    name: 'the mouse clicks',
    events: [ 'mouse over', 'mouse down', 'mouse up', 'mouse click' ],
    isOpen: false,
  },
  {
    start: 'opened by the focus',
    name: 'the mouse enters and leaves',
    events: [ 'mouse over', 'mouse out' ],
    isOpen: true,
  },
  {
    start: 'opened by a hover',
    name: 'the text gets the focus and loses it',
    events: [ 'focus', 'blur' ],
    isOpen: false,
    isOpenInLink: true,
  },
  {
    start: 'opened by the focus',
    name: 'the mouse enters, then the focus leaves',
    events: [ 'mouse over', 'blur' ],
    isOpen: false,
    isOpenInLink: true,
  },
];

// In a link, the mouse holds the tooltip open when the focus leaves. These are the mice that must not.
const LINK_ONLY_CASES: Array<PointerCase> = [
  {
    start: 'opened by the focus after Escape has closed it for the mouse',
    name: 'the focus leaves',
    events: [ 'blur' ],
    isOpen: false,
  },
  {
    start: 'opened by the focus',
    name: 'the mouse enters, a pen hovers and leaves, then the focus leaves',
    events: [ 'mouse over', 'pen over', 'pen out', 'blur' ],
    isOpen: false,
  },
  {
    start: 'opened by the focus',
    name: 'the mouse enters right after a finger has been lifted without a click, then the focus leaves',
    events: [ 'finger over', 'finger down', 'finger up', 'finger out', 'mouse over', 'blur' ],
    isOpen: false,
  },
];

const playCase = async(page: Page, { start, events }: PointerCase) => {
  await sendEvents(page, START_EVENTS[start]);
  await expect(getTooltip(page)).toBeVisible({ visible: start !== 'closed' });

  await sendEvents(page, events);
  await page.waitForTimeout(SETTLE_MS);
};

POINTER_CASES.forEach((pointerCase) => {
  const { start, name, events, isOpen, interactive } = pointerCase;
  const result = isOpen ? 'open' : 'closed';

  test(`tooltip ${ start }: ${ name }, so it is ${ result }`, async({ render, page }) => {
    // plain text can't take the focus, so a press on it sends nothing but the events in the list
    const isPlainText = ![ ...START_EVENTS[start], ...events ].includes('focus');
    await render(<TruncatedTextTooltipStory isPlainText={ isPlainText } interactive={ interactive }/>);
    await playCase(page, pointerCase);
    await expect(getTooltip(page)).toBeVisible({ visible: isOpen });
  });
});

// The same in a link, which takes the focus instead of the text. A click or a tap follows the link and closes the tooltip, so neither can have opened it.
// A press that gives the link the focus is left out too: that focus is not a visible one, so it opens nothing, but one that a script gives is.
const LINK_CASES = POINTER_CASES.filter(({ start, events }) => (
  start !== 'opened by a mouse click' && start !== 'opened by a tap' && !(events.includes('pen down') && events.includes('focus'))
)).concat(LINK_ONLY_CASES);

LINK_CASES.forEach((pointerCase) => {
  const { start, name, isOpen, isOpenInLink = isOpen, interactive } = pointerCase;
  const result = isOpenInLink ? 'open' : 'closed';

  test(`in a link, tooltip ${ start }: ${ name }, so it is ${ result }`, async({ render, page }) => {
    await render(<TruncatedTextTooltipStory isPlainText isInLink interactive={ interactive }/>);
    await playCase(page, pointerCase);
    await expect(getTooltip(page)).toBeVisible({ visible: isOpenInLink });
  });
});

test('a tooltip opened by a hover closes when a pen that was held down and lifted without a click goes away', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory isPlainText/>);

  await sendEvents(page, [ 'mouse over' ]);
  await expect(getTooltip(page)).toBeVisible();

  await sendEvents(page, [ 'pen over', 'pen down', 'wait', 'pen up' ]);
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await sendEvents(page, [ 'pen out' ]);
  await expect(getTooltip(page)).toBeHidden();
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
  await render(<TruncatedTextTooltipStory isPlainText/>);

  await sendEvents(page, [ 'mouse over' ]);
  await expect(getTooltip(page)).toBeVisible();

  // The page itself times the click: its timers run in the order they are due,
  // so the click always comes 50 ms after the leave and before the end of the 100 ms close delay, on a slow machine too.
  const stateBeforeClick = await getTooltip(page).evaluate(async(tooltip, text) => {
    const eventInit = { bubbles: true, pointerType: 'pen' };
    [ 'pointerover', 'pointerdown', 'pointerup', 'pointerout' ].forEach((type) => text?.dispatchEvent(new PointerEvent(type, eventInit)));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const state = tooltip.getAttribute('data-state');
    text?.dispatchEvent(new PointerEvent('click', { ...eventInit, detail: 1 }));
    return state;
  }, await getText(page).elementHandle());
  expect(stateBeforeClick).toBe('open');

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

  await pen.moveTo(OUTSIDE);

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

test('a press inside an interactive tooltip takes the focus from the text, so the tooltip closes when the pointer leaves', async({ render, page }) => {
  await render(<TruncatedTextTooltipStory interactive/>);

  await page.keyboard.press('Tab');
  await expect(getTooltip(page)).toBeVisible();
  await page.getByText('full text').click({ position: { x: 5, y: 5 } });
  await expect(getText(page)).not.toBeFocused();
  await page.waitForTimeout(SETTLE_MS);
  await expect(getTooltip(page)).toBeVisible();

  await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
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
    await sendEvents(page, [ 'mouse out' ]);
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
