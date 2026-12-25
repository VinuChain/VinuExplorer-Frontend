// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { onFontsLoad } from './fontsLoad';

// jsdom has no web fonts, so the test says when the browser would be done with them
class Fonts extends EventTarget {
  status = 'loading';
}

let fonts: Fonts;

const finishLoading = () => {
  fonts.status = 'loaded';
  fonts.dispatchEvent(new Event('loadingdone'));
};

const startLoading = () => {
  fonts.status = 'loading';
};

beforeEach(() => {
  fonts = new Fonts();
  Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
});

afterEach(() => {
  // whatever a test leaves behind is called and gone
  finishLoading();
  Reflect.deleteProperty(document, 'fonts');
});

describe('onFontsLoad', () => {
  it('calls back when the fonts have arrived, and only once', () => {
    const callback = vi.fn();
    onFontsLoad(callback);
    expect(callback).not.toHaveBeenCalled();

    finishLoading();
    expect(callback).toHaveBeenCalledTimes(1);

    startLoading();
    finishLoading();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('never calls back if no font was loading', () => {
    finishLoading();
    const add = vi.spyOn(fonts, 'addEventListener');
    const callback = vi.fn();
    onFontsLoad(callback);
    expect(add).not.toHaveBeenCalled();

    startLoading();
    finishLoading();
    expect(callback).not.toHaveBeenCalled();
  });

  it('waits for the next event if other fonts have started to load', () => {
    const callback = vi.fn();
    onFontsLoad(callback);

    fonts.dispatchEvent(new Event('loadingdone'));
    expect(callback).not.toHaveBeenCalled();

    finishLoading();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('does not call back after it was cancelled', () => {
    const cancelled = vi.fn();
    const callback = vi.fn();
    onFontsLoad(cancelled)();
    onFontsLoad(callback);

    finishLoading();
    expect(cancelled).not.toHaveBeenCalled();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('calls back again if it is asked again while it calls back', () => {
    const second = vi.fn();
    onFontsLoad(() => {
      startLoading();
      onFontsLoad(second);
    });

    finishLoading();
    expect(second).not.toHaveBeenCalled();

    finishLoading();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('has one listener for all callbacks, and none without them', () => {
    const add = vi.spyOn(fonts, 'addEventListener');
    const remove = vi.spyOn(fonts, 'removeEventListener');

    const cancel = [ vi.fn(), vi.fn(), vi.fn() ].map(onFontsLoad);
    expect(add).toHaveBeenCalledTimes(1);

    cancel.forEach((fn) => fn());
    expect(remove).toHaveBeenCalledTimes(1);

    startLoading();
    onFontsLoad(vi.fn());
    expect(add).toHaveBeenCalledTimes(2);

    finishLoading();
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('does nothing in a browser that cannot tell', () => {
    Reflect.deleteProperty(document, 'fonts');
    const callback = vi.fn();

    expect(() => onFontsLoad(callback)()).not.toThrow();
    expect(callback).not.toHaveBeenCalled();
  });
});
