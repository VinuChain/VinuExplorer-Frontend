// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import FittedTagName from './FittedTagName';

vi.mock('@chakra-ui/react', async() => {
  const { createElement, forwardRef } = await import('react');
  return {
    [String('Box')]: forwardRef<HTMLSpanElement, { children?: React.ReactNode; title?: string }>(
      ({ children, title }, ref) => createElement('span', { ref, title }, children),
    ),
  };
});

const TEXT_WIDTH = 1000;
const slot = { width: 0, onResize: () => {} };

const resizeTo = (width: number) => act(() => {
  slot.width = width;
  slot.onResize();
});

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) {
      slot.onResize = callback;
    }
    observe() {}
    disconnect() {}
  });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0);
    return 1;
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => slot.width);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(TEXT_WIDTH);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('gives a name that no longer fits its full text as a title, however small the last step was', () => {
  slot.width = TEXT_WIDTH;
  render(<FittedTagName text="A long tag name"/>);

  resizeTo(704);
  expect(screen.queryByTitle('A long tag name')).toBeNull();

  resizeTo(690);
  expect(screen.getByTitle('A long tag name')).toBeTruthy();
});
