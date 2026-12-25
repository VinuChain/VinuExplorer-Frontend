// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LinkText } from './linkFocus';
import { describeLink, registerLinkText } from './linkFocus';

let unregister: Array<() => void> = [];

// a text that is cut when its element says so; `open` measures it, as a real tooltip would
const addText = (element: HTMLElement | null) => {
  const ref = { current: element };
  const text = {
    ref,
    open: vi.fn(() => Number(ref.current?.scrollWidth) > Number(ref.current?.clientWidth)),
    close: vi.fn(),
  } satisfies LinkText;
  unregister.push(registerLinkText(text));
  return text;
};

const get = (id: string) => document.getElementById(id) as HTMLElement;

// jsdom has no reliable ":focus-visible", so the test says whether the browser would show the focus
let isFocusVisible = false;

const focusByKeyboard = (element: HTMLElement) => {
  isFocusVisible = true;
  element.focus();
};

const focusByPress = (element: HTMLElement) => {
  isFocusVisible = false;
  element.focus();
};

const countFocusListeners = (spy: { mock: { calls: Array<Array<unknown>> } }) => spy.mock.calls.filter(([ type ]) => type === 'focusin').length;

// long enough for everything that a new text starts
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const readLayout = vi.fn();

beforeEach(() => {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function(this: Element, selector) {
    return matches.call(this, selector.replace(':focus-visible', isFocusVisible ? ':focus' : ':not(*)'));
  });
  // jsdom has no layout: every element is 100px wide, and `data-width` is the width of its text
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => {
    readLayout();
    return 100;
  });
  vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function(this: Element) {
    readLayout();
    return Number(this.getAttribute('data-width'));
  });
});

afterEach(() => {
  unregister.forEach((fn) => fn());
  unregister = [];
  document.body.innerHTML = '';
  readLayout.mockClear();
  vi.restoreAllMocks();
});

describe('a page with hundreds of texts', () => {
  const COUNT = 300;

  beforeEach(() => {
    document.body.innerHTML = Array.from({ length: COUNT }, (_, index) => (
      `<a href="#" id="link-${ index }"><span id="text-${ index }" data-width="200"></span></a>`
    )).join('');
  });

  it('has one listener, which goes away with the last text', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');

    const texts = Array.from({ length: COUNT }, (_, index) => addText(get(`text-${ index }`)));
    expect(countFocusListeners(add)).toBe(1);

    unregister.slice(1).forEach((fn) => fn());
    expect(countFocusListeners(remove)).toBe(0);
    focusByKeyboard(get('link-0'));
    expect(texts[0].open).toHaveBeenCalledTimes(1);

    unregister[0]();
    expect(countFocusListeners(remove)).toBe(1);
    get('link-0').blur();
    focusByKeyboard(get('link-0'));
    expect(texts[0].open).toHaveBeenCalledTimes(1);

    addText(get('text-1'));
    expect(countFocusListeners(add)).toBe(2);
  });

  it('measures nothing before a link gets the focus, and then only the text of that link', async() => {
    const texts = Array.from({ length: COUNT }, (_, index) => addText(get(`text-${ index }`)));
    await settle();
    expect(readLayout).not.toHaveBeenCalled();

    focusByKeyboard(get('link-150'));
    expect(readLayout).toHaveBeenCalledTimes(2);
    expect(texts.filter(({ open }) => open.mock.calls.length > 0)).toEqual([ texts[150] ]);
  });

  it('measures only the text of the link that has the focus when the texts come', async() => {
    focusByKeyboard(get('link-150'));
    const texts = Array.from({ length: COUNT }, (_, index) => addText(get(`text-${ index }`)));

    await settle();
    expect(readLayout).toHaveBeenCalledTimes(2);
    expect(texts.filter(({ open }) => open.mock.calls.length > 0)).toEqual([ texts[150] ]);
  });
});

describe('a text that comes when its link already has the focus', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <a href="#" id="link">
        <span id="fits" data-width="50"></span>
        <b id="outer" data-width="200"><i id="inner" data-width="200"></i></b>
      </a>
      <button id="button"></button>
    `;
  });

  it('opens once, and closes once when the focus leaves', async() => {
    focusByKeyboard(get('link'));
    const text = addText(get('outer'));

    await settle();
    expect(text.open).toHaveBeenCalledTimes(1);
    expect(text.close).not.toHaveBeenCalled();
    get('link').blur();
    expect(text.close).toHaveBeenCalledTimes(1);
  });

  it('is the first one that is cut, of all the texts that come together', async() => {
    focusByKeyboard(get('link'));
    // React runs the effects of the inner text first
    const inner = addText(get('inner'));
    const outer = addText(get('outer'));
    const fits = addText(get('fits'));

    await settle();
    expect(outer.open).toHaveReturnedWith(true);
    expect(fits.open).toHaveReturnedWith(false);
    expect(inner.open).not.toHaveBeenCalled();
  });

  it('does not open next to a text that is open', async() => {
    const inner = addText(get('inner'));
    focusByKeyboard(get('link'));
    expect(inner.open).toHaveBeenCalledTimes(1);

    const outer = addText(get('outer'));
    await settle();
    expect(outer.open).not.toHaveBeenCalled();
    expect(inner.open).toHaveBeenCalledTimes(1);
  });

  it('does not open when it comes back while the link still has the same focus', async() => {
    const text = addText(get('outer'));
    focusByKeyboard(get('link'));
    expect(text.open).toHaveBeenCalledTimes(1);

    // the user may have closed it with Escape
    unregister[0]();
    const sameText = addText(get('outer'));
    await settle();
    expect(sameText.open).not.toHaveBeenCalled();

    get('link').blur();
    focusByKeyboard(get('link'));
    expect(sameText.open).toHaveBeenCalledTimes(1);
  });

  it('opens when it comes back in a later focus', async() => {
    addText(get('outer'));
    focusByKeyboard(get('link'));
    unregister[0]();
    get('link').blur();
    focusByKeyboard(get('link'));

    const sameText = addText(get('outer'));
    await settle();
    expect(sameText.open).toHaveBeenCalledTimes(1);
  });

  it('stays closed after a press, and when something else has the focus', async() => {
    focusByPress(get('link'));
    const text = addText(get('outer'));
    await settle();
    expect(text.open).not.toHaveBeenCalled();

    focusByKeyboard(get('button'));
    const otherText = addText(get('inner'));
    await settle();
    expect(otherText.open).not.toHaveBeenCalled();
    expect(readLayout).not.toHaveBeenCalled();
  });
});

describe('a link with several texts', () => {
  it('opens the first text that is cut, whatever the order in which the texts were added', () => {
    document.body.innerHTML = `
      <a href="#" id="link">
        <span id="fits" data-width="50"></span>
        <b><span id="cut" data-width="200"></span></b>
        <span id="also-cut" data-width="200"></span>
      </a>
    `;
    const alsoCut = addText(get('also-cut'));
    const cut = addText(get('cut'));
    const fits = addText(get('fits'));

    focusByKeyboard(get('link'));
    expect(fits.open).toHaveReturnedWith(false);
    expect(cut.open).toHaveReturnedWith(true);
    expect(alsoCut.open).not.toHaveBeenCalled();

    get('link').blur();
    expect(cut.close).toHaveBeenCalledTimes(1);
    expect(fits.close).not.toHaveBeenCalled();
    expect(alsoCut.close).not.toHaveBeenCalled();
  });

  it('prefers the outer one of two nested texts', () => {
    document.body.innerHTML = '<a href="#" id="link"><b id="outer" data-width="200"><i id="inner" data-width="200"></i></b></a>';
    const inner = addText(get('inner'));
    const outer = addText(get('outer'));

    focusByKeyboard(get('link'));
    expect(outer.open).toHaveBeenCalledTimes(1);
    expect(inner.open).not.toHaveBeenCalled();
  });
});

describe('the description of a link', () => {
  const getDescribedBy = () => get('link').getAttribute('aria-describedby');

  it('names the element until it is taken out', () => {
    document.body.innerHTML = '<a href="#" id="link"></a>';

    const undo = describeLink(get('link'), 'tooltip');
    expect(getDescribedBy()).toBe('tooltip');
    undo();
    expect(getDescribedBy()).toBeNull();
  });

  it('keeps the elements that others named, before and in the meantime', () => {
    document.body.innerHTML = '<a href="#" id="link" aria-describedby="hint"></a>';

    const undo = describeLink(get('link'), 'tooltip');
    expect(getDescribedBy()).toBe('hint tooltip');
    const undoOther = describeLink(get('link'), 'other');
    undo();
    expect(getDescribedBy()).toBe('hint other');
    undoOther();
    expect(getDescribedBy()).toBe('hint');
  });
});

it('opens the text again when the focus comes back', () => {
  document.body.innerHTML = '<a href="#" id="link"><span id="text" data-width="200"></span></a>';
  const text = addText(get('text'));

  focusByKeyboard(get('link'));
  get('link').blur();
  focusByKeyboard(get('link'));
  get('link').blur();
  expect(text.open).toHaveBeenCalledTimes(2);
  expect(text.close).toHaveBeenCalledTimes(2);

  // nothing was opened this time, so there is nothing to close
  focusByPress(get('link'));
  get('link').blur();
  expect(text.close).toHaveBeenCalledTimes(2);
});

it('finds a text whose element was replaced', () => {
  document.body.innerHTML = '<a href="#" id="link"><span id="text" data-width="200"></span></a>';
  const text = addText(get('text'));

  get('link').innerHTML = '<b id="new-text" data-width="200"></b>';
  text.ref.current = get('new-text');
  focusByKeyboard(get('link'));
  expect(text.open).toHaveReturnedWith(true);
});

it('opens a text that is the link itself, also when the link has the focus already', async() => {
  document.body.innerHTML = '<a href="#" id="link" data-width="200"></a>';
  focusByKeyboard(get('link'));
  const text = addText(get('link'));

  await settle();
  expect(text.open).toHaveBeenCalledTimes(1);
  get('link').blur();
  focusByKeyboard(get('link'));
  expect(text.open).toHaveBeenCalledTimes(2);
});

it('tells the text where the focus goes', () => {
  document.body.innerHTML = '<a href="#" id="link"><span id="text" data-width="200"></span></a><button id="button"></button>';
  const text = addText(get('text'));

  focusByKeyboard(get('link'));
  focusByKeyboard(get('button'));
  expect(text.close).toHaveBeenCalledTimes(1);
  expect(text.close).toHaveBeenCalledWith(expect.objectContaining({ relatedTarget: get('button') }));
});

it('ignores a press, focus on other elements, and texts that are not inside the link', () => {
  document.body.innerHTML = `
    <a href="#" id="link"><span id="text" data-width="200"></span></a>
    <button id="button"><span id="button-text" data-width="200"></span></button>
  `;
  const texts = [ 'text', 'button-text' ].map((id) => addText(get(id)));
  const missing = addText(null);

  focusByPress(get('link'));
  expect(document.activeElement).toBe(get('link'));
  focusByKeyboard(get('button'));

  [ ...texts, missing ].forEach(({ open }) => expect(open).not.toHaveBeenCalled());
});
