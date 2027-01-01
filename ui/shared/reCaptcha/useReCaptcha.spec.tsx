// @vitest-environment jsdom

import type React from 'react';
import type ReCAPTCHA from 'react-google-recaptcha';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, renderHook } from 'vitest/lib';

import useReCaptcha from './useReCaptcha';

// Google adds one of these to the page for every widget, and leaves the old ones behind.
const addChallenge = (title = 'recaptcha challenge expires in two minutes') => {
  const container = document.createElement('div');
  container.innerHTML = '<div class="backdrop"></div><div><iframe></iframe></div>';
  const iframe = container.querySelector('iframe') as HTMLIFrameElement;
  iframe.title = title;
  iframe.setAttribute('src', 'https://www.google.com/recaptcha/api2/bframe?hl=de&v=1&k=key');
  document.body.append(container);
  return container.querySelector('.backdrop') as HTMLElement;
};

const setWidget = (ref: React.RefObject<ReCAPTCHA | null>, executeAsync: () => Promise<string>) => {
  ref.current = { executeAsync } as ReCAPTCHA;
};

describe('useReCaptcha', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('keeps single requests tied to the original challenge', async() => {
    const backdrop = addChallenge();
    const { result } = renderHook(() => useReCaptcha());
    const { ref, executeAsync } = result.current;
    setWidget(ref, () => new Promise(() => {}));
    const onClose = vi.fn();
    await act(async() => {
      executeAsync().catch(onClose);
    });

    const otherBackdrop = addChallenge();
    await act(async() => {
      fireEvent.click(otherBackdrop);
    });
    expect(onClose).not.toHaveBeenCalled();

    await act(async() => {
      fireEvent.click(backdrop);
    });
    expect(onClose).toHaveBeenCalledWith(new Error('ReCaptcha is not solved'));
  });

  it.each([ false, true ])('notices a closed challenge in any language (batch: %s)', async(trackReplacements) => {
    const backdrop = addChallenge('reCAPTCHA-Aufgabe läuft in zwei Minuten ab');
    const { result } = renderHook(() => useReCaptcha({ trackReplacements }));
    const { ref, executeAsync } = result.current;
    setWidget(ref, () => new Promise(() => {}));
    const onClose = vi.fn();
    await act(async() => {
      executeAsync().catch(onClose);
    });
    await act(async() => {
      fireEvent.click(backdrop);
    });
    expect(onClose).toHaveBeenCalledWith(new Error('ReCaptcha is not solved'));
  });

  it('listens only while a batch challenge is pending', async() => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const { result, unmount } = renderHook(() => useReCaptcha({ trackReplacements: true }));
    const { ref, executeAsync } = result.current;

    const start = async() => {
      const backdrop = addChallenge();
      const { promise, resolve } = Promise.withResolvers<string>();
      const onToken = vi.fn();
      const onClose = vi.fn();
      setWidget(ref, () => promise);
      await act(async() => {
        executeAsync().then(onToken, onClose);
      });

      const clicks = add.mock.calls.filter(([ event ]) => event === 'click');
      expect(clicks).toHaveLength(1);
      const listener = clicks[0][1];
      expect(remove).not.toHaveBeenCalledWith('click', listener, true);

      const expectDetached = () => {
        expect(remove).toHaveBeenCalledWith('click', listener, true);
        add.mockClear();
        remove.mockClear();
      };
      return { backdrop, resolve, onToken, onClose, expectDetached };
    };

    expect(add).not.toHaveBeenCalledWith('click', expect.any(Function), true);
    const first = await start();
    await act(async() => first.resolve('token'));
    expect(first.onToken).toHaveBeenCalledWith('token');
    first.expectDetached();

    const second = await start();
    await act(async() => {
      fireEvent.click(document.body);
    });
    expect(second.onClose).not.toHaveBeenCalled();
    await act(async() => {
      fireEvent.click(second.backdrop);
    });
    expect(second.onClose).toHaveBeenCalledWith(new Error('ReCaptcha is not solved'));
    expect(second.onToken).not.toHaveBeenCalled();
    second.expectDetached();

    const last = await start();
    await act(async() => unmount());
    last.expectDetached();
    expect(last.onClose).toHaveBeenCalledWith(new Error('ReCaptcha was removed'));
  });
});
