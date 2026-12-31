// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { onFontsLoad } from './fontsLoad';

// long enough for everything that the arrival of a font starts
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// jsdom has no web fonts, so the test says when the browser starts to load one and when it is done
class Font {
  status = 'unloaded';
  isLoading = false;
  getPromise = vi.fn();
  private finish: (error?: Error) => void = () => {};
  private promise = new Promise<void>((resolve, reject) => {
    this.finish = (error) => error ? reject(error) : resolve();
  });

  get loaded() {
    this.getPromise();
    return this.promise;
  }

  start(status = 'loading') {
    this.status = status;
    this.isLoading = true;
  }

  finishLoading() {
    this.status = 'loaded';
    this.isLoading = false;
    this.finish();
  }

  async arrive() {
    this.finishLoading();
    await settle();
  }

  async fail() {
    this.status = 'error';
    this.isLoading = false;
    this.finish(new Error('no such font'));
    await settle();
  }
}

let font: Font;
let otherFont: Font;
let pageFont: Font;

beforeEach(() => {
  font = new Font();
  otherFont = new Font();
  pageFont = new Font();
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: {
      get status() {
        return font.isLoading || otherFont.isLoading ? 'loading' : 'loaded';
      },
      [Symbol.iterator]: () => [ pageFont, font, otherFont ][Symbol.iterator](),
    },
  });
});

afterEach(async() => {
  // so that nothing waits for the fonts of an old test
  await font.arrive();
  await otherFont.arrive();
  await pageFont.arrive();
  Reflect.deleteProperty(document, 'fonts');
});

describe('onFontsLoad', () => {
  it('calls back when the font has arrived, and only once', async() => {
    const callback = vi.fn();
    font.start();
    onFontsLoad(callback);
    await settle();
    expect(callback).not.toHaveBeenCalled();

    await font.arrive();
    expect(callback).toHaveBeenCalledTimes(1);

    // another text waits for another font
    const otherCallback = vi.fn();
    otherFont.start();
    onFontsLoad(otherCallback);
    await otherFont.arrive();
    expect(otherCallback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('never calls back if no font was loading', async() => {
    const callback = vi.fn();
    onFontsLoad(callback);

    font.start();
    await font.arrive();
    expect(callback).not.toHaveBeenCalled();
    expect(font.getPromise).not.toHaveBeenCalled();
  });

  it('waits for a font that has the status of an error while it loads, as in WebKit', async() => {
    const callback = vi.fn();
    font.start('error');
    onFontsLoad(callback);
    await settle();
    expect(callback).not.toHaveBeenCalled();

    await font.arrive();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('waits also for a font that starts to load in the meantime', async() => {
    const callback = vi.fn();
    font.start();
    onFontsLoad(callback);

    otherFont.start();
    await font.arrive();
    expect(callback).not.toHaveBeenCalled();

    await otherFont.arrive();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('waits also for that font when the browser drops another one, as WebKit does', async() => {
    const callback = vi.fn();
    pageFont.status = 'loaded';
    font.start();
    onFontsLoad(callback);

    pageFont.status = 'unloaded';
    otherFont.start();
    await font.arrive();
    expect(callback).not.toHaveBeenCalled();

    await otherFont.arrive();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('waits for a new font without waiting again for a failed one', async() => {
    const callback = vi.fn();
    font.start();
    onFontsLoad(callback);

    await font.fail();
    expect(callback).toHaveBeenCalledTimes(1);

    // WebKit can report the same status for a pending font and a failed one.
    const otherCallback = vi.fn();
    otherFont.start('error');
    onFontsLoad(otherCallback);
    await settle();
    expect(otherCallback).not.toHaveBeenCalled();

    await otherFont.arrive();
    expect(otherCallback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(otherFont.getPromise).toHaveBeenCalledTimes(1);
    expect(font.getPromise).toHaveBeenCalledTimes(1);
  });

  it('does not let a slow font hold back the others', async() => {
    vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
    try {
      const callback = vi.fn();
      const cancelled = vi.fn();
      font.start();
      otherFont.start();
      onFontsLoad(callback);
      const cancel = onFontsLoad(cancelled);

      font.finishLoading();
      await vi.advanceTimersByTimeAsync(2_999);
      expect(callback).not.toHaveBeenCalled();
      cancel();
      await vi.advanceTimersByTimeAsync(1);
      expect(callback).toHaveBeenCalledTimes(1);

      // the text can have the slow font
      otherFont.finishLoading();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(callback).toHaveBeenCalledTimes(2);
      expect(cancelled).not.toHaveBeenCalled();
      expect(font.getPromise).toHaveBeenCalledTimes(1);
      expect(otherFont.getPromise).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('calls back again when several fonts are slow', async() => {
    vi.useFakeTimers({ toFake: [ 'setTimeout', 'clearTimeout' ] });
    try {
      const callback = vi.fn();
      font.start();
      otherFont.start();
      pageFont.start();
      onFontsLoad(callback);

      font.finishLoading();
      await vi.advanceTimersByTimeAsync(3_000);
      expect(callback).toHaveBeenCalledTimes(1);

      otherFont.finishLoading();
      await vi.advanceTimersByTimeAsync(3_000);
      expect(callback).toHaveBeenCalledTimes(2);

      pageFont.finishLoading();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(callback).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not wait for a font that loads again after its promise has settled', async() => {
    const callback = vi.fn();
    font.start();
    onFontsLoad(callback);
    await font.arrive();

    font.start();
    const otherCallback = vi.fn();
    onFontsLoad(otherCallback);
    await settle();
    expect(otherCallback).not.toHaveBeenCalled();
    expect(font.getPromise).toHaveBeenCalledTimes(1);
  });

  it('does not call back after it was cancelled', async() => {
    const cancelled = vi.fn();
    const callback = vi.fn();
    font.start();
    onFontsLoad(cancelled)();
    onFontsLoad(callback);

    await font.arrive();
    expect(cancelled).not.toHaveBeenCalled();
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('calls back again if it is asked again while it calls back', async() => {
    const second = vi.fn();
    font.start();
    onFontsLoad(() => {
      otherFont.start();
      onFontsLoad(second);
    });

    await font.arrive();
    expect(second).not.toHaveBeenCalled();

    await otherFont.arrive();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('waits only once for all callbacks', async() => {
    const callbacks = [ vi.fn(), vi.fn(), vi.fn() ];
    font.start();
    callbacks.forEach((callback) => onFontsLoad(callback));
    expect(font.getPromise).toHaveBeenCalledTimes(1);

    await font.arrive();
    callbacks.forEach((callback) => expect(callback).toHaveBeenCalledTimes(1));
    expect(font.getPromise).toHaveBeenCalledTimes(1);
  });

  it('does nothing in a browser that cannot tell', () => {
    Reflect.deleteProperty(document, 'fonts');
    const callback = vi.fn();

    expect(() => onFontsLoad(callback)()).not.toThrow();
    expect(callback).not.toHaveBeenCalled();
  });
});
