import React from 'react';

import { test, expect } from 'playwright/lib';

import { TooltipDisabledByClickStory, TooltipDisabledWithCallerStateStory, TooltipFixedOpenStory } from './TooltipStateStory';

// longer than any open or close delay
const SETTLE_MS = 400;
// long enough to disable the tooltip before a hover opens it, on a slow machine too
const OPEN_DELAY_MS = 1_000;

const NARROW = { width: 300, height: 200 };
const WIDE = { width: 1200, height: 200 };
const OUTSIDE = { x: 280, y: 180 };

test.use({ viewport: NARROW, hasTouch: true });

// a new page starts with the pointer in its corner; keep it away from the content
test.beforeEach(({ page }) => page.mouse.move(OUTSIDE.x, OUTSIDE.y));

test('every tap on a trigger that the caller keeps closed asks to open', async({ render, page }) => {
  await render(<TooltipFixedOpenStory open={ false }/>);

  await page.getByText('trigger').tap();
  await expect(page.getByText('requests: true', { exact: true })).toBeVisible();
  await page.getByText('trigger').tap();
  await expect(page.getByText('requests: true,true', { exact: true })).toBeVisible();
  await expect(page.getByText('tip text')).toBeHidden();
});

test('taps on and outside a trigger that the caller keeps open ask to close', async({ render, page }) => {
  await render(<TooltipFixedOpenStory open/>);
  await expect(page.getByText('tip text')).toBeVisible();

  await page.getByText('trigger').tap();
  await expect(page.getByText('requests: false', { exact: true })).toBeVisible();
  await page.touchscreen.tap(OUTSIDE.x, OUTSIDE.y);
  await expect(page.getByText('requests: false,false', { exact: true })).toBeVisible();
  await expect(page.getByText('tip text')).toBeVisible();
});

test('a pending open is dropped when the tooltip becomes disabled', async({ render, page }) => {
  await render(<TooltipDisabledByClickStory/>);

  await page.getByText('trigger').tap();
  await page.waitForTimeout(SETTLE_MS);
  await expect(page.getByText('requests: none')).toBeVisible();

  await page.getByText('enable').tap();
  await page.waitForTimeout(SETTLE_MS);
  await expect(page.getByText('tip text')).toBeHidden();
});

test('a pending close still counts when the tooltip becomes disabled', async({ render, page }) => {
  await render(<TooltipDisabledByClickStory defaultOpen/>);
  await expect(page.getByText('tip text')).toBeVisible();

  await page.getByText('trigger').tap();
  await expect(page.getByText('requests: false', { exact: true })).toBeVisible();

  await page.getByText('enable').tap();
  await page.waitForTimeout(SETTLE_MS);
  await expect(page.getByText('tip text')).toBeHidden();
  await expect(page.getByText('requests: false', { exact: true })).toBeVisible();
});

test('an open tooltip that becomes disabled with no close pending stays closed when enabled again', async({ render, page }) => {
  await render(<TooltipDisabledByClickStory defaultOpen isDisabledByTrigger={ false }/>);
  await page.waitForTimeout(SETTLE_MS);
  await expect(page.getByText('tip text')).toBeVisible();
  await expect(page.getByText('requests: none')).toBeVisible();

  // a real tap outside the trigger would schedule a close, so send only the click event
  await page.getByText('disable').dispatchEvent('click');
  await expect(page.getByText('tip text')).toBeHidden();
  await expect(page.getByText('requests: false', { exact: true })).toBeVisible();

  await page.getByText('enable').dispatchEvent('click');
  await page.waitForTimeout(SETTLE_MS);
  await expect(page.getByText('tip text')).toBeHidden();
  await expect(page.getByText('requests: false', { exact: true })).toBeVisible();

  await page.getByText('trigger').tap();
  await expect(page.getByText('tip text')).toBeVisible();
});

test('an open tooltip whose state the caller holds stays closed after being disabled and enabled', async({ render, page }) => {
  await render(<TooltipDisabledWithCallerStateStory/>);
  await expect(page.getByText('tip text')).toBeVisible();

  await page.getByText('disable').dispatchEvent('click');
  await expect(page.getByText('caller state: closed')).toBeVisible();
  await expect(page.getByText('tip text')).toBeHidden();

  await page.getByText('enable').dispatchEvent('click');
  await page.waitForTimeout(SETTLE_MS);
  await expect(page.getByText('caller state: closed')).toBeVisible();
  await expect(page.getByText('tip text')).toBeHidden();

  await page.getByText('trigger').tap();
  await expect(page.getByText('tip text')).toBeVisible();
});

test('a hover does not open a tooltip that becomes disabled during the open delay', async({ render, page }) => {
  await render(<TooltipDisabledByClickStory openDelay={ OPEN_DELAY_MS } isDisabledByTrigger={ false }/>);

  await page.getByText('trigger').hover();
  await page.getByText('disable').dispatchEvent('click');
  await page.waitForTimeout(OPEN_DELAY_MS + SETTLE_MS);
  await expect(page.getByText('requests: none')).toBeVisible();
  await expect(page.getByText('tip text')).toBeHidden();

  await page.mouse.move(OUTSIDE.x, OUTSIDE.y);
  await page.getByText('enable').dispatchEvent('click');
  await page.waitForTimeout(OPEN_DELAY_MS + SETTLE_MS);
  await expect(page.getByText('requests: none')).toBeVisible();
  await expect(page.getByText('tip text')).toBeHidden();

  // only a new hover opens it
  await page.getByText('trigger').hover();
  await expect(page.getByText('tip text')).toBeVisible();
});

test('a hover does not open a tooltip that is disabled and enabled again within the open delay', async({ render, page }) => {
  await render(<TooltipDisabledByClickStory openDelay={ OPEN_DELAY_MS } isDisabledByTrigger={ false }/>);

  await page.getByText('trigger').hover();
  await page.getByText('disable').dispatchEvent('click');
  await page.waitForTimeout(OPEN_DELAY_MS / 2);
  await page.getByText('enable').dispatchEvent('click');

  // the delay of the hover ends in this time, and a delay that started when the tooltip was enabled would not
  await page.waitForTimeout(OPEN_DELAY_MS * 0.75);
  await expect(page.getByText('requests: none')).toBeVisible();
  await expect(page.getByText('tip text')).toBeHidden();
});

test('an open tooltip that is disabled on mobile stays closed when the window gets wide again', async({ render, page }) => {
  await page.setViewportSize(WIDE);
  await render(<TooltipDisabledByClickStory defaultOpen disableOnMobile isDisabledByTrigger={ false }/>);
  await expect(page.getByText('tip text')).toBeVisible();

  await page.setViewportSize(NARROW);
  await expect(page.getByText('tip text')).toBeHidden();
  await expect(page.getByText('requests: false', { exact: true })).toBeVisible();

  await page.setViewportSize(WIDE);
  await page.waitForTimeout(SETTLE_MS);
  await expect(page.getByText('tip text')).toBeHidden();
  await expect(page.getByText('requests: false', { exact: true })).toBeVisible();

  // it is enabled again: a hover opens it
  await page.getByText('trigger').hover();
  await expect(page.getByText('tip text')).toBeVisible();
});
