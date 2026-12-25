// @vitest-environment jsdom

import { act, fireEvent, renderHook } from '@testing-library/react';
import type React from 'react';
import type ReCAPTCHA from 'react-google-recaptcha';

import { afterEach, describe, expect, it, vi } from 'vitest';

import useReCaptcha from './useReCaptcha';

// Google adds one of these to the page for every widget, and leaves the old ones behind.
const addChallenge = () => {
  const container = document.createElement('div');
  container.innerHTML = '<div class="backdrop"></div><div><iframe title="recaptcha challenge expires in two minutes"></iframe></div>';
  document.body.append(container);
  return container.querySelector('.backdrop') as HTMLElement;
};

const setWidget = (ref: React.RefObject<ReCAPTCHA | null>, executeAsync: () => Promise<string>) => {
  ref.current = { executeAsync } as ReCAPTCHA;
};

describe('useReCaptcha', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('fails when the user closes a captcha that follows a solved one', async() => {
    const { result } = renderHook(() => useReCaptcha());
    const { ref, executeAsync } = result.current;

    addChallenge();
    setWidget(ref, () => Promise.resolve('token'));
    await act(async() => expect(await executeAsync()).toBe('token'));

    const backdrop = addChallenge();
    setWidget(ref, () => new Promise(() => {}));
    const onClose = vi.fn();
    await act(async() => {
      executeAsync().catch(onClose);
    });

    await act(async() => {
      fireEvent.click(document.body);
    });
    expect(onClose).not.toHaveBeenCalled();

    await act(async() => {
      fireEvent.click(backdrop);
    });
    expect(onClose).toHaveBeenCalledWith(new Error('ReCaptcha is not solved'));
  });
});
