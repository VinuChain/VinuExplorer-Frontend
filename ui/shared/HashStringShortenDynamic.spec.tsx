// @vitest-environment jsdom

import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { afterEach, expect, it, vi } from 'vitest';

import HashStringShortenDynamic from './HashStringShortenDynamic';

vi.mock('@chakra-ui/react', () => ({ chakra: { span: 'span' } }));
vi.mock('ui/shared/LinkTextTooltip', () => ({ 'default': () => null }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fonts');
});

it('stops watching a hidden hash on unmount when a resize runs before the first frame', async() => {
  vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loading' } });
  const frames: Array<FrameRequestCallback> = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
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
  const root = createRoot(container);
  try {
    flushSync(() => root.render(<HashStringShortenDynamic hash="0x123456789" noTooltip/>));
    expect(frames).toHaveLength(1);
    // A background tab can run the resize timer while animation frames are paused.
    window.dispatchEvent(new Event('resize'));
    await vi.runAllTimersAsync();
    expect(watched.has(container)).toBe(true);

    frames.forEach((callback) => callback(performance.now()));
    await vi.runAllTimersAsync();
  } finally {
    root.unmount();
  }
  expect(watched.size).toBe(0);
});
