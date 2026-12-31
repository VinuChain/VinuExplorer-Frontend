import type { BoxProps } from '@chakra-ui/react';
import { Box } from '@chakra-ui/react';
import type { Page } from '@playwright/test';
import React from 'react';

import { addLateFont, FALLBACK_FONT, LATE_FONT } from 'playwright/helpers/lateFont';
import { test, expect } from 'playwright/lib';

import HashStringShortenDynamic from './HashStringShortenDynamic';
import HashStringShortenDynamicStory from './HashStringShortenDynamicStory';

const HASH = '0x376db52955d5bce114d0ccea2dcf22289b4eae1b86bcae5a59bb5fdbfef48899';
const SHORTENED = /^0x[0-9a-f]+\.\.\.8899$/;

// longer than the delay of a tooltip or of a new measurement
const SETTLE_MS = 600;

const ROWS_NUM = 200;
// the box, the whole hash, and 6 steps to find the longest text that fits
const MAX_READS_PER_ROUND = 8;

const getHashes = (page: Page) => page.getByText(/^0x/);
const getLength = async(page: Page) => ((await getHashes(page).textContent()) ?? '').length;
const getLateFontStatus = (page: Page) => page.evaluate(() => [ ...document.fonts ].find((face) => face.family === 'LateFont')?.status);

const isInsideBox = (page: Page) => getHashes(page).evaluateAll((nodes) => nodes.every((node) => (
  node.getBoundingClientRect().right <= Number(node.parentElement?.getBoundingClientRect().right)
)));

const getHashElement = (width: number, { key, weight = 500 }: { key?: number; weight?: BoxProps['fontWeight'] } = {}) => (
  <Box key={ key } w={ `${ width }px` } fontSize="16px" fontWeight={ weight } css={{ fontFamily: LATE_FONT }} overflow="hidden" whiteSpace="nowrap">
    <HashStringShortenDynamic hash={ HASH }/>
  </Box>
);

// in the font that shows the text until the web font arrives
const getFullWidth = (page: Page) => page.evaluate(({ text, font }) => {
  const element = document.createElement('span');
  element.style.font = `500 16px ${ font }`;
  element.textContent = text;
  document.body.appendChild(element);
  const { width } = element.getBoundingClientRect();
  element.remove();
  return width;
}, { text: HASH, font: FALLBACK_FONT });

interface Counts {
  // how often the page waits for a font, and how often it asks for one
  waits: number;
  requests: number;
  // the layout reads of the hashes and their boxes
  reads: number;
}

// as on a second visit: a font of the page that arrives during a test can cause a measurement of its own
const loadPageFonts = (page: Page) => page.evaluate(() => Promise.all(
  [ ...document.fonts ].filter(({ family }) => family !== 'LateFont' && family !== 'OtherFont').map((face) => face.load()),
));

// call it before the render
const startCounting = (page: Page) => page.evaluate(() => {
  const counts: Counts = { waits: 0, requests: 0, reads: 0 };
  Object.assign(window, { hashCounts: counts });

  const getLoaded = Object.getOwnPropertyDescriptor(FontFace.prototype, 'loaded')?.get;
  Object.defineProperty(FontFace.prototype, 'loaded', {
    configurable: true,
    get(this: FontFace) {
      counts.waits++;
      return getLoaded?.call(this);
    },
  });

  // WebKit can forget what is set on `document.fonts` itself
  const fontsPrototype = Object.getPrototypeOf(document.fonts) as FontFaceSet;
  const load = fontsPrototype.load;
  fontsPrototype.load = function(this: FontFaceSet, ...args: Parameters<typeof load>) {
    counts.requests++;
    return load.apply(this, args);
  };

  const getBoundingClientRect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function() {
    counts.reads += this.textContent?.startsWith('0x') ? 1 : 0;
    return getBoundingClientRect.call(this);
  };
});

const getCounts = (page: Page) => page.evaluate(() => ({ ...(window as unknown as { hashCounts: Counts }).hashCounts }));

test('a hash is cut to the width of its box when its font was there first', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  await sendFont();
  expect(await getLateFontStatus(page)).toBe('loaded');
  await render(getHashElement(200));

  await expect(getHashes(page)).toHaveText(SHORTENED);
  expect(await isInsideBox(page)).toBe(true);
});

test('a hash is cut again when its font arrives late +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  await render(getHashElement(200));
  await expect(getHashes(page)).toHaveText(SHORTENED);
  const length = await getLength(page);

  await sendFont();
  expect(await getLateFontStatus(page)).toBe('loaded');
  await expect.poll(() => getLength(page)).toBeLessThan(length);
  await expect(getHashes(page)).toHaveText(SHORTENED);
  expect(await isInsideBox(page)).toBe(true);
});

test('a shortened hash uses the whole flex row when a narrower font arrives +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page, { size: 65 });
  // Like a token in mobile search, the box shrinks to the text it shows.
  const address = '0xC35Cc7223B0175245E9964f2E3119c261E8e21F9';
  await render(
    <Box display="flex" w="310px" fontSize="14px" fontWeight={ 500 } css={{ fontFamily: LATE_FONT }}>
      <Box overflow="hidden" whiteSpace="nowrap">
        <HashStringShortenDynamic hash={ address } noTooltip/>
      </Box>
    </Box>,
  );
  await expect(getHashes(page)).toHaveText(/^0x.+\.\.\.21F9$/);

  await sendFont();
  await expect(getHashes(page)).toHaveText(address);
  expect(await isInsideBox(page)).toBe(true);
});

test('a hash shown without a resize fits when its font arrives +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  // Another part of the page starts loading the font while the section is hidden.
  await page.evaluate(() => {
    void document.fonts.load('500 16px LateFont');
  });
  await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe('loading');

  await render(<div hidden data-testid="section">{ getHashElement(200) }</div>);
  await expect(getHashes(page)).toHaveText(HASH);
  await expect(getHashes(page)).toBeHidden();
  // Let the first measurement finish while the section still has no width.
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.getByTestId('section').evaluate((element) => element.removeAttribute('hidden'));
  await expect(getHashes(page)).toBeVisible();

  await sendFont();
  await expect(getHashes(page)).toHaveText(SHORTENED);
  expect(await isInsideBox(page)).toBe(true);
});

test('a hash added by clicking is measured again after its font arrives +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  await render(<HashStringShortenDynamicStory hash={ HASH } font={ LATE_FONT } groups={ [ { count: 0 }, { count: 1 } ] }/>);
  await expect(getHashes(page)).toHaveCount(0);
  // Only the click starts loading the hash font. No earlier font load can trigger a second measurement.
  await page.evaluate(async() => {
    await document.fonts.ready;
  });
  await page.getByRole('button', { name: 'add' }).click();
  await expect(getHashes(page)).toHaveText(SHORTENED);
  const length = await getLength(page);

  await sendFont();
  await expect.poll(() => getLength(page)).toBeLessThan(length);
  await expect(getHashes(page)).toHaveText(SHORTENED);
  expect(await isInsideBox(page)).toBe(true);
});

// the weights of the hashes in the app; a browser asks for the file of a weight only when it lays out a text that has it
[ 400, 500, 600, 700 ].forEach((weight) => {
  test(`a hash is cut again if it is the first text of its font with the weight ${ weight } +@mobile`, async({ render, page }) => {
    // another weight of the same font is there already; WebKit shows the text in it until the right one arrives
    const sendOtherWeight = await addLateFont(page, { weight: weight === 500 ? 600 : 500, size: 80 });
    await sendOtherWeight();
    const sendFont = await addLateFont(page, { weight });
    const getStatus = () => page.evaluate((value) => ({
      page: document.fonts.status,
      font: [ ...document.fonts ].find((face) => face.family === 'LateFont' && face.weight === value)?.status,
    }), String(weight));
    await expect.poll(getStatus).toEqual({ page: 'loaded', font: 'unloaded' });

    await render(getHashElement(200, { weight }));
    await expect(getHashes(page)).toHaveText(SHORTENED);
    // WebKit doesn't say "loading" here
    expect(await getStatus()).toEqual({ page: 'loading', font: expect.not.stringMatching('unloaded') });
    const length = await getLength(page);

    await sendFont();
    await expect.poll(() => getLength(page)).toBeLessThan(length);
    expect(await isInsideBox(page)).toBe(true);
  });
});

test('a hash that stops fitting when its font arrives is cut and gets a tooltip', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  await render(getHashElement(Math.ceil(await getFullWidth(page)) + 4));
  await page.waitForTimeout(SETTLE_MS);
  await expect(getHashes(page)).toHaveText(HASH);

  await sendFont();
  await expect(getHashes(page)).toHaveText(SHORTENED);
  expect(await isInsideBox(page)).toBe(true);

  await getHashes(page).hover();
  await expect(page.getByRole('tooltip')).toHaveText(HASH);
});

const getManyHashes = () => <div>{ Array.from({ length: ROWS_NUM }, (_, index) => getHashElement(200, { key: index })) }</div>;

const waitForLayout = (page: Page) => page.evaluate(async() => {
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
});

const setHidden = async(page: Page, hidden: boolean) => {
  await page.getByTestId('section').evaluate((element, value) => element.toggleAttribute('hidden', value), hidden);
  await waitForLayout(page);
};

test('a hidden hash first requests its font on reveal +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  await render(<div hidden data-testid="section">{ getHashElement(200) }</div>);
  await waitForLayout(page);
  await expect(getHashes(page)).toHaveText(HASH);
  await setHidden(page, false);
  await expect(getHashes(page)).toHaveText(SHORTENED);
  const length = await getLength(page);

  await sendFont();
  await expect.poll(() => getLength(page)).toBeLessThan(length);
  expect(await isInsideBox(page)).toBe(true);
});

test('a hidden hash fits when the font arrives before reveal +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  await render(<div hidden data-testid="section">{ getHashElement(200) }</div>);
  await waitForLayout(page);
  await sendFont();
  await setHidden(page, false);
  await expect(getHashes(page)).toHaveText(SHORTENED);
  expect(await isInsideBox(page)).toBe(true);
});

test('a hash hidden again while its font arrives fits on the next reveal +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  await render(<div hidden data-testid="section">{ getHashElement(200) }</div>);
  await waitForLayout(page);
  await setHidden(page, false);
  await expect(getHashes(page)).toHaveText(SHORTENED);
  const length = await getLength(page);
  await setHidden(page, true);
  await sendFont();
  await setHidden(page, false);
  await expect.poll(() => getLength(page)).toBeLessThan(length);
  expect(await isInsideBox(page)).toBe(true);
});

test('hidden hashes with a ready font wait for a width before any measurement +@mobile', async({ render, page }, testInfo) => {
  const sendFont = await addLateFont(page);
  await sendFont();
  await loadPageFonts(page);
  await startCounting(page);
  await render(<div data-testid="section" style={{ display: 'none' }}>{ getManyHashes() }</div>);
  await expect(getHashes(page)).toHaveCount(ROWS_NUM);
  await waitForLayout(page);
  const hidden = await getCounts(page);
  expect(hidden.reads).toBe(0);

  await page.getByTestId('section').evaluate((element) => element.style.removeProperty('display'));
  await expect(getHashes(page)).toHaveText(Array(ROWS_NUM).fill(SHORTENED));
  const shown = await getCounts(page);
  await testInfo.attach('counts', { body: JSON.stringify({ hidden, shown }), contentType: 'application/json' });
  expect(shown.reads).toBeGreaterThan(0);
  expect(shown.reads).toBeLessThanOrEqual(ROWS_NUM * MAX_READS_PER_ROUND);
  expect(await isInsideBox(page)).toBe(true);
});

test('hidden hashes stop waiting for a width on unmount +@mobile', async({ render, page }) => {
  await page.evaluate(() => {
    const watched = new Set<Element>();
    const observers = new Set<ResizeObserver>();
    const { observe, unobserve } = ResizeObserver.prototype;
    ResizeObserver.prototype.observe = function(target, options) {
      if (target.closest('[data-testid="section"]')) {
        observers.add(this);
        watched.add(target);
      }
      observe.call(this, target, options);
    };
    ResizeObserver.prototype.unobserve = function(target) {
      watched.delete(target);
      unobserve.call(this, target);
    };
    Object.assign(window, { countWatches: () => [ observers.size, watched.size ] });
  });
  const counts = () => page.evaluate(() => (window as unknown as { countWatches: () => Array<number> }).countWatches());
  const component = await render(<div hidden data-testid="section">{ getHashElement(200) }{ getHashElement(300) }</div>);
  await expect.poll(counts).toEqual([ 1, 2 ]);
  await component.unmount();
  await expect.poll(counts).toEqual([ 1, 0 ]);
});

const waitForHashes = async(page: Page, rowsNum = ROWS_NUM) => {
  await expect(getHashes(page)).toHaveCount(rowsNum);
  await expect(getHashes(page).last()).toHaveText(SHORTENED);
  await page.waitForTimeout(SETTLE_MS);
};

test('many hashes wait together for a late font, and each is measured once more +@mobile', async({ render, page }, testInfo) => {
  const sendFont = await addLateFont(page);
  const sendOtherFont = await addLateFont(page, { family: 'OtherFont' });
  await loadPageFonts(page);
  await startCounting(page);

  await render(getManyHashes());
  await waitForHashes(page);
  const first = await getCounts(page);

  await sendFont();
  await page.waitForTimeout(SETTLE_MS);
  const afterFont = await getCounts(page);

  // a font that none of the hashes has
  await sendOtherFont();
  await page.waitForTimeout(SETTLE_MS);
  const afterOtherFont = await getCounts(page);

  await testInfo.attach('counts', { body: JSON.stringify({ first, afterFont, afterOtherFont }), contentType: 'application/json' });

  // once for each font that is loading, not for each hash
  expect(first.waits).toBeGreaterThan(0);
  expect(first.waits).toBeLessThan(ROWS_NUM / 10);
  expect(first.requests).toBe(0);
  expect(first.reads).toBeGreaterThan(0);
  expect(first.reads).toBeLessThanOrEqual(ROWS_NUM * MAX_READS_PER_ROUND);
  expect(afterFont.reads).toBeGreaterThan(first.reads);
  expect(afterFont.reads - first.reads).toBeLessThanOrEqual(ROWS_NUM * MAX_READS_PER_ROUND);
  expect(afterOtherFont.reads).toBe(afterFont.reads);
});

test('the page waits only once for its fonts, however many hashes it has +@mobile', async({ render, page }) => {
  await addLateFont(page);
  await startCounting(page);

  await render(<HashStringShortenDynamicStory hash={ HASH } font={ LATE_FONT } groups={ [ { count: 1 }, { count: 49 }, { count: 150 } ] }/>);
  await waitForHashes(page, 1);
  // once for each font that is loading
  const { waits } = await getCounts(page);
  expect(waits).toBeGreaterThan(0);

  await page.getByText('add').click();
  await waitForHashes(page, 50);
  expect((await getCounts(page)).waits).toBe(waits);

  await page.getByText('add').click();
  await waitForHashes(page, 200);
  expect((await getCounts(page)).waits).toBe(waits);
});

test('the font helper reports an unexpected load failure +@mobile', async({ page }) => {
  const sendFont = await addLateFont(page);
  await page.route('**/LateFont-500.woff2', (route) => route.abort());

  const [ result ] = await Promise.allSettled([ sendFont() ]);
  expect(await getLateFontStatus(page)).toBe('error');
  expect(result.status).toBe('rejected');
  expect(result).toMatchObject({ reason: { message: expect.stringMatching(/network\s*error/i) } });
});

test('the font helper reports a font that the page does not have +@mobile', async({ page }) => {
  const sendFont = await addLateFont(page);
  await page.evaluate(() => {
    [ ...document.querySelectorAll('style') ].find((style) => style.textContent?.includes('LateFont'))?.remove();
  });
  await expect(sendFont()).rejects.toThrow('The page has no font');
});

test('the font helper reports a font that loads although it should fail +@mobile', async({ page }) => {
  const sendFont = await addLateFont(page);
  await sendFont();
  await expect(sendFont(false)).rejects.toThrow('it should have failed');
});

test('a hash is cut again although another font never arrives +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page);
  await addLateFont(page, { family: 'OtherFont' });
  await render(<div>{ getHashElement(200) }<span style={{ fontFamily: 'OtherFont, sans-serif', fontWeight: 500 }}>other</span></div>);
  await expect(getHashes(page)).toHaveText(SHORTENED);
  const length = await getLength(page);

  await sendFont();
  // the hashes wait 3 seconds for the other font, and the whole test has 10
  await expect.poll(() => getLength(page), { timeout: 6_000 }).toBeLessThan(length);
  await expect(getHashes(page)).toHaveText(SHORTENED);
  expect(await isInsideBox(page)).toBe(true);
  expect(await page.evaluate(() => document.fonts.status)).toBe('loading');
});

test('a hash still fits when its font cannot be loaded +@mobile', async({ render, page }) => {
  const errors: Array<Error> = [];
  page.on('pageerror', (error) => errors.push(error));
  const sendFont = await addLateFont(page);
  await render(getHashElement(200));
  await expect(getHashes(page)).toHaveText(SHORTENED);
  const length = await getLength(page);

  await sendFont(false);
  expect(await getLateFontStatus(page)).toBe('error');
  await page.waitForTimeout(SETTLE_MS);
  await expect(getHashes(page)).toHaveText(SHORTENED);
  expect(await getLength(page)).toBe(length);
  expect(await isInsideBox(page)).toBe(true);
  expect(errors).toEqual([]);
});

test('a hash is cut again for a font that starts to load while the page waits for another one +@mobile', async({ render, page }) => {
  const sendFont = await addLateFont(page, { size: 80 });
  const sendBoldFont = await addLateFont(page, { weight: 700 });
  await render(<HashStringShortenDynamicStory hash={ HASH } font={ LATE_FONT } groups={ [ { count: 1 }, { count: 1, weight: 700 } ] }/>);
  await waitForHashes(page, 1);

  await page.getByText('add').click();
  await waitForHashes(page, 2);

  await sendFont();
  await page.waitForTimeout(SETTLE_MS);
  await sendBoldFont();
  await expect.poll(() => isInsideBox(page)).toBe(true);
  await expect(getHashes(page)).toHaveText([ SHORTENED, SHORTENED ]);
});

test('a hash is cut again when a narrower window gives it a font weight that arrives late', async({ render, page }) => {
  const sendWideFont = await addLateFont(page, { weight: 700, size: 80 });
  await sendWideFont();
  const sendNarrowFont = await addLateFont(page, { weight: 500 });
  await render(getHashElement(200, { weight: { base: 500, lg: 700 } }));
  await expect(getHashes(page)).toHaveText(SHORTENED);

  await page.setViewportSize({ width: 600, height: 700 });
  await page.waitForTimeout(SETTLE_MS);
  const length = await getLength(page);

  await sendNarrowFont();
  await expect.poll(() => getLength(page)).toBeLessThan(length);
  expect(await isInsideBox(page)).toBe(true);
});

test('hashes that leave the page before their font arrives are not measured again +@mobile', async({ render, page }) => {
  const errors: Array<Error> = [];
  page.on('pageerror', (error) => errors.push(error));
  const sendFont = await addLateFont(page);
  await loadPageFonts(page);
  await startCounting(page);
  const component = await render(getManyHashes());
  await waitForHashes(page);
  const { reads } = await getCounts(page);

  await component.unmount();
  await sendFont();
  await page.waitForTimeout(SETTLE_MS);
  expect((await getCounts(page)).reads).toBe(reads);
  expect(errors).toEqual([]);
});

test('hashes are measured only once when their font is there already +@mobile', async({ render, page }, testInfo) => {
  const sendFont = await addLateFont(page);
  const sendOtherFont = await addLateFont(page, { family: 'OtherFont' });
  await sendFont();
  // only the other font is not there
  await loadPageFonts(page);
  await startCounting(page);

  await render(getManyHashes());
  await waitForHashes(page);
  const first = await getCounts(page);

  await sendOtherFont();
  await page.waitForTimeout(SETTLE_MS);
  const afterOtherFont = await getCounts(page);

  await testInfo.attach('counts', { body: JSON.stringify({ first, afterOtherFont }), contentType: 'application/json' });

  expect(first.waits).toBe(0);
  expect(first.requests).toBe(0);
  expect(first.reads).toBeGreaterThan(0);
  expect(first.reads).toBeLessThanOrEqual(ROWS_NUM * MAX_READS_PER_ROUND);
  expect(afterOtherFont.reads).toBe(first.reads);
});
