// @vitest-environment jsdom

import React from 'react';

import { afterEach, expect, it, vi } from 'vitest';
import { act, render } from 'vitest/lib';

import HashStringShortenDynamic from './HashStringShortenDynamic';

vi.mock('@chakra-ui/react', () => ({ chakra: { span: 'span' } }));
vi.mock('ui/shared/LinkTextTooltip', () => ({
  'default': ({ children, content }: { children: React.ReactNode; content: string }) => <>{ children }<i>{ content }</i></>,
}));

const HASH = '0x376db52955d5bce114d0ccea2dcf22289b4eae1b86bcae5a59bb5fdbfef48899';
const OTHER_HASH = '0xc35cc7223b0175245e9964f2e3119c261e8e21f9b4eae1b86bcae5a59bb51234';
const BOX_WIDTH = 200;
const CHAR_WIDTH = 10;

// jsdom has no layout
const mockWidths = () => {
  const mock = { boxWidth: BOX_WIDTH, boxReads: 0 };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function(this: Element) {
    const isBox = this.tagName === 'DIV';
    mock.boxReads += isBox ? 1 : 0;
    return { width: isBox ? mock.boxWidth : (this.textContent ?? '').length * CHAR_WIDTH } as DOMRect;
  });
  return mock;
};

const mockFrames = () => {
  const frames: Array<FrameRequestCallback> = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  return frames;
};

const runFrames = (frames: Array<FrameRequestCallback>) => act(async() => {
  frames.splice(0).forEach((callback) => callback(performance.now()));
  await vi.runAllTimersAsync();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'fonts');
});

it('stops watching a hidden hash on unmount when a resize runs before the first frame', async() => {
  vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loading' } });
  const frames = mockFrames();
  const watched = new Set<Element>();
  vi.stubGlobal('ResizeObserver', class {
    observe(target: Element) {
      watched.add(target);
    }
    unobserve(target: Element) {
      watched.delete(target);
    }
  });

  const container = document.createElement('div');
  container.hidden = true;
  const { unmount } = render(<HashStringShortenDynamic hash="0x123456789" noTooltip/>, { container });
  try {
    expect(frames).toHaveLength(1);
    // A background tab can run the resize timer while animation frames are paused.
    window.dispatchEvent(new Event('resize'));
    await vi.runAllTimersAsync();
    expect(watched.has(container)).toBe(true);

    frames.forEach((callback) => callback(performance.now()));
    await vi.runAllTimersAsync();
  } finally {
    unmount();
  }
  expect(watched.size).toBe(0);
});

it('measures a visible hash once when a resize runs before the first frame, and once more when its font arrives', async() => {
  vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
  let arrive = () => {};
  const font = { status: 'loading', loaded: new Promise<void>((resolve) => {
    arrive = resolve;
  }) };
  Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loading', [Symbol.iterator]: () => [ font ][Symbol.iterator]() } });
  const frames = mockFrames();
  const widths = mockWidths();
  render(<HashStringShortenDynamic hash={ HASH } noTooltip/>);

  window.dispatchEvent(new Event('resize'));
  await act(() => vi.runAllTimersAsync());
  await runFrames(frames);
  expect(widths.boxReads).toBe(1);

  await act(async() => {
    font.status = 'loaded';
    arrive();
    await vi.runAllTimersAsync();
  });
  expect(widths.boxReads).toBe(2);
});

it('shows a new hash at once, without the text or the tooltip of the old one', async() => {
  vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
  // the page is loading a font, so the measurement waits for a frame
  Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loading', [Symbol.iterator]: () => [][Symbol.iterator]() } });
  const frames = mockFrames();
  mockWidths();
  const { container, rerender } = render(<HashStringShortenDynamic hash={ HASH }/>);
  await runFrames(frames);
  expect(container.querySelector('span')?.textContent).toMatch(/^0x376d.*\.\.\.8899$/);
  expect(container.querySelector('i')?.textContent).toBe(HASH);

  rerender(<HashStringShortenDynamic hash={ OTHER_HASH }/>);
  expect(container.querySelector('span')?.textContent).toBe(OTHER_HASH);
  expect(container.querySelector('i')).toBeNull();

  await runFrames(frames);
  expect(container.querySelector('span')?.textContent).toMatch(/^0xc35c.*\.\.\.1234$/);
  expect(container.querySelector('i')?.textContent).toBe(OTHER_HASH);
});

it('shows a new hash that arrives while its box is hidden', async() => {
  vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
  const widths = mockWidths();
  const { container, rerender } = render(<HashStringShortenDynamic hash={ HASH } noTooltip/>);
  await act(() => vi.runAllTimersAsync());
  expect(container.textContent).toMatch(/^0x376d.*\.\.\.8899$/);

  widths.boxWidth = 0;
  rerender(<HashStringShortenDynamic hash={ OTHER_HASH } noTooltip/>);
  await act(() => vi.runAllTimersAsync());
  expect(container.textContent).toBe(OTHER_HASH);
});
