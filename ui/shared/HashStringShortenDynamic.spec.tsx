// @vitest-environment jsdom

import React from 'react';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render } from 'vitest/lib';

import HashStringShortenDynamic from './HashStringShortenDynamic';

vi.mock('@chakra-ui/react', () => ({ chakra: { span: 'span' } }));
vi.mock('ui/shared/LinkTextTooltip', () => ({
  'default': ({ children, content }: { children: React.ReactNode; content: string }) => <>{ children }<i>{ content }</i></>,
}));

const HASH = '0x376db52955d5bce114d0ccea2dcf22289b4eae1b86bcae5a59bb5fdbfef48899';
const OTHER_HASH = '0xc35cc7223b0175245e9964f2e3119c261e8e21f9b4eae1b86bcae5a59bb51234';
const SHORTENED = /^0x376d.*\.\.\.8899$/;
const OTHER_SHORTENED = /^0xc35c.*\.\.\.1234$/;
const BOX_WIDTH = 200;
const CHAR_WIDTH = 10;

// jsdom has no layout, no web fonts and no frames, so the tests say what they do
let boxWidth: number;
let boxReads: number;
let frames: Array<FrameRequestCallback>;

type Notify = () => void;
// the component keeps its first observer, so all tests share one
const watched = new Map<Element, Notify>();
class Observer {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    watched.set(target, () => this.callback([ { target, contentRect: { width: boxWidth } } as unknown as ResizeObserverEntry ], this as ResizeObserver));
  }
  unobserve(target: Element) {
    watched.delete(target);
  }
  disconnect() {}
}

const createFont = () => {
  let settle = () => {};
  const loaded = new Promise<void>((resolve) => {
    settle = resolve;
  });
  const font = { status: 'loading', loaded, arrive: () => {
    font.status = 'loaded';
    settle();
  } };
  return font;
};

const setLoadingFonts = (...fonts: Array<ReturnType<typeof createFont>>) => {
  Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loading', [Symbol.iterator]: () => fonts[Symbol.iterator]() } });
};

const runTimers = () => act(() => vi.runAllTimersAsync());

const runFrames = () => act(async() => {
  frames.splice(0).forEach((callback) => callback(performance.now()));
  await vi.runAllTimersAsync();
});

const getText = (container: HTMLElement) => container.querySelector('span')?.textContent;
const getTooltip = (container: HTMLElement) => container.querySelector('i')?.textContent;

beforeEach(() => {
  boxWidth = BOX_WIDTH;
  boxReads = 0;
  frames = [];
  vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal('ResizeObserver', Observer);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function(this: Element) {
    const isBox = this.tagName === 'DIV';
    boxReads += isBox ? 1 : 0;
    return { width: isBox ? boxWidth : (this.textContent ?? '').length * CHAR_WIDTH } as DOMRect;
  });
});

afterEach(() => {
  cleanup();
  // the component shares one frame, so a frame that a failed test leaves would block the next test
  frames.splice(0).forEach((callback) => callback(performance.now()));
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'fonts');
});

it('stops watching a hidden hash on unmount when a resize runs before the first frame', async() => {
  boxWidth = 0;
  setLoadingFonts();
  const { unmount } = render(<HashStringShortenDynamic hash={ HASH } noTooltip/>);
  expect(frames).toHaveLength(1);
  // A background tab can run the resize timer while animation frames are paused.
  window.dispatchEvent(new Event('resize'));
  await runTimers();
  expect(watched.size).toBe(1);

  await runFrames();
  unmount();
  expect(watched.size).toBe(0);
});

it('measures a visible hash once when a resize runs before the first frame, and once more when its font arrives', async() => {
  const font = createFont();
  setLoadingFonts(font);
  render(<HashStringShortenDynamic hash={ HASH } noTooltip/>);

  window.dispatchEvent(new Event('resize'));
  await runTimers();
  await runFrames();
  expect(boxReads).toBe(1);

  font.arrive();
  await runTimers();
  expect(boxReads).toBe(2);
});

it('shows a new hash at once and keeps its tooltip', async() => {
  // the page is loading a font, so the measurement waits for a frame
  setLoadingFonts();
  const { container, rerender } = render(<HashStringShortenDynamic hash={ HASH }/>);
  await runFrames();
  expect(getText(container)).toMatch(SHORTENED);
  expect(getTooltip(container)).toBe(HASH);
  const element = container.querySelector('span');

  rerender(<HashStringShortenDynamic hash={ OTHER_HASH }/>);
  expect(getText(container)).toBe(OTHER_HASH);
  expect(getTooltip(container)).toBe(OTHER_HASH);

  await runFrames();
  expect(getText(container)).toMatch(OTHER_SHORTENED);
  expect(getTooltip(container)).toBe(OTHER_HASH);
  // a new element would mean a new tooltip, which stays closed although the link still has the focus
  expect(container.querySelector('span')).toBe(element);
});

it('has no tooltip after a new hash turns out to fit', async() => {
  const { container, rerender } = render(<HashStringShortenDynamic hash={ HASH }/>);
  await runTimers();
  expect(getTooltip(container)).toBe(HASH);

  rerender(<HashStringShortenDynamic hash="0x123456789"/>);
  await runTimers();
  expect(getText(container)).toBe('0x123456789');
  expect(getTooltip(container)).toBeUndefined();
});

it('shows a new hash that arrives while its box is hidden, and shortens it when the box opens', async() => {
  const { container, rerender } = render(<HashStringShortenDynamic hash={ HASH } noTooltip/>);
  await runTimers();
  expect(getText(container)).toMatch(SHORTENED);

  boxWidth = 0;
  rerender(<HashStringShortenDynamic hash={ OTHER_HASH } noTooltip/>);
  await runTimers();
  expect(getText(container)).toBe(OTHER_HASH);

  boxWidth = BOX_WIDTH;
  watched.forEach((notify) => notify());
  await runTimers();
  expect(getText(container)).toMatch(OTHER_SHORTENED);
  expect(watched.size).toBe(0);
});

it('waits only for a width when its box was hidden before a slow font arrives', async() => {
  const font = createFont();
  const slowFont = createFont();
  setLoadingFonts(font, slowFont);
  render(<HashStringShortenDynamic hash={ HASH } noTooltip/>);
  await runFrames();
  expect(boxReads).toBe(1);

  // the page stops waiting for the slow font for a while, and finds the box hidden
  boxWidth = 0;
  font.arrive();
  await runTimers();
  expect(boxReads).toBe(2);
  expect(watched.size).toBe(1);

  slowFont.arrive();
  await runTimers();
  expect(boxReads).toBe(2);
  expect(watched.size).toBe(1);
});
