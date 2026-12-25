import React from 'react';

import { test, expect } from 'playwright/lib';

import { TooltipDisabledByClickStory, TooltipFixedOpenStory } from './TooltipStateStory';

// longer than any open or close delay
const SETTLE_MS = 400;

const OUTSIDE = { x: 280, y: 180 };

test.use({ viewport: { width: 300, height: 200 }, hasTouch: true });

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
