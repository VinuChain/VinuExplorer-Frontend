import React from 'react';
import type ReCAPTCHA from 'react-google-recaptcha';

import getErrorCauseStatusCode from 'lib/errors/getErrorCauseStatusCode';
import getErrorObjStatusCode from 'lib/errors/getErrorObjStatusCode';

// Google translates the iframe title, so match the address of the challenge page instead.
const CHALLENGE_SELECTOR = 'div:has(div):has(iframe[src*="/recaptcha/"][src*="/bframe"])';

export default function useReCaptcha({ trackReplacements = false } = {}) {
  const ref = React.useRef<ReCAPTCHA>(null);
  const rejectCb = React.useRef<((error: Error) => void) | null>(null);

  const [ isOpen, setIsOpen ] = React.useState(false);
  const [ isInitError, setIsInitError ] = React.useState(false);

  const executeAsync: () => Promise<string | null> = React.useCallback(async() => {
    setIsOpen(true);
    const tokenPromise = ref.current?.executeAsync() || Promise.reject(new Error('Unable to execute ReCaptcha'));
    const modalOpenPromise = new Promise<null>((resolve, reject) => {
      rejectCb.current = reject;
    });

    const result = Promise.race([ tokenPromise, modalOpenPromise ]);
    return trackReplacements ? result.finally(() => setIsOpen(false)) : result;
  }, [ ref, trackReplacements ]);

  const handleContainerClick = React.useCallback(() => {
    setIsOpen(false);
    rejectCb.current?.(new Error('ReCaptcha is not solved'));
  }, []);

  const handleInitError = React.useCallback(() => {
    setIsInitError(true);
  }, []);

  React.useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (trackReplacements) {
      // Every public tag request gets a new widget, and earlier containers can stay in the DOM.
      const handleClick = (event: MouseEvent) => {
        if (event.target instanceof Element && event.target.closest(CHALLENGE_SELECTOR)) {
          handleContainerClick();
        }
      };
      window.document.addEventListener('click', handleClick, true);
      return () => window.document.removeEventListener('click', handleClick, true);
    }

    const container = window.document.querySelector(CHALLENGE_SELECTOR);
    container?.addEventListener('click', handleContainerClick);

    return () => {
      container?.removeEventListener('click', handleContainerClick);
    };
  }, [ isOpen, handleContainerClick, trackReplacements ]);

  React.useEffect(() => {
    if (trackReplacements) {
      // A batch must not wait for a challenge that disappeared with its widget.
      return () => rejectCb.current?.(new Error('ReCaptcha was removed'));
    }
  }, [ trackReplacements ]);

  const fetchProtectedResource: <T>(fetcher: (token?: string) => Promise<T>, token?: string) => Promise<T> = React.useCallback(async(fetcher, token) => {
    try {
      const result = await fetcher(token);
      return result;
    } catch (error) {
      const statusCode = error instanceof Error ? getErrorCauseStatusCode(error) : getErrorObjStatusCode(error);
      if (statusCode === 429) {
        const token = await executeAsync();

        if (!token) {
          throw new Error('ReCaptcha is not solved');
        }

        return fetchProtectedResource(fetcher, token);
      }

      throw error;
    }
  }, [ executeAsync ]);

  return React.useMemo(() => ({
    ref,
    executeAsync,
    isInitError,
    onInitError: handleInitError,
    fetchProtectedResource,
  }), [ ref, executeAsync, isInitError, handleInitError, fetchProtectedResource ]);
}
