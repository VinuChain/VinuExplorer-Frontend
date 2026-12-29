// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import FittedTagName from './FittedTagName';

vi.mock('@chakra-ui/react', async() => {
  const { createElement, forwardRef } = await import('react');
  return {
    [String('Box')]: forwardRef<HTMLSpanElement, { children?: React.ReactNode; title?: string; transform?: string }>(
      ({ children, title, transform }, ref) => createElement('span', { ref, title, style: { transform } }, children),
    ),
  };
});

const TEXT_WIDTH = 1000;
const slot = { width: 0, textWidth: TEXT_WIDTH, onResize: () => {} };

const resizeTo = (width: number) => act(() => {
  slot.width = width;
  slot.onResize();
});

beforeEach(() => {
  slot.textWidth = TEXT_WIDTH;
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
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => slot.textWidth);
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

  resizeTo(704);
  expect(screen.queryByTitle('A long tag name')).toBeNull();
  expect(screen.getByText('A long tag name').style.transform).toBe('scale(0.704)');
});

it.each([
  { width: 250, textWidth: 251, expected: 250 / 251 },
  { width: 200, textWidth: 250, next: 199, expected: 199 / 250 },
  { width: 199, textWidth: 250, next: 200, expected: 200 / 250 },
])('fits a one-pixel difference at $width / $textWidth', ({ width, textWidth, next, expected }) => {
  slot.width = width;
  slot.textWidth = textWidth;
  render(<FittedTagName text="Name"/>);
  if (next !== undefined) {
    resizeTo(next);
  }
  expect(screen.getByText('Name').style.transform).toBe(`scale(${ expected })`);
});

it('updates the scale when a font changes the text width by one pixel', () => {
  slot.width = 200;
  slot.textWidth = 249;
  render(<FittedTagName text="Name"/>);
  slot.textWidth = 250;
  act(() => slot.onResize());

  expect(screen.getByText('Name').style.transform).toBe('scale(0.8)');
});

it('removes the scale when the last pixel fits', () => {
  slot.width = 200;
  slot.textWidth = 250;
  render(<FittedTagName text="Name"/>);

  resizeTo(249);
  resizeTo(250);
  expect(screen.getByText('Name').style.transform).toBe('');
});
