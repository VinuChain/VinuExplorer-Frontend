// this component trims hash string like 0x123...4567 (always 4 chars after dots)
// or shows full hash string, if fits

// i can't do this with pure css. if you can, feel free to replace it

// if i use <span text-overflow=ellipsis>some chars</span><span>last 4 chars</span>
// i have an unremovable gap between dots and second span

// so i did it with js

import type { BoxProps } from '@chakra-ui/react';
import { chakra } from '@chakra-ui/react';
import { debounce } from 'es-toolkit';
import React, { useCallback, useEffect, useRef } from 'react';

import { onFontsLoad } from 'toolkit/utils/fontsLoad';
import LinkTextTooltip from 'ui/shared/LinkTextTooltip';

const TAIL_LENGTH = 4;
const HEAD_MIN_LENGTH = 4;

// Let fonts already loading on the page finish before the first measurement if they can.
// Share the frame so all hashes start their measurements together.
let nextFrame: Promise<void> | undefined;
function waitForFrame() {
  nextFrame ??= new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      nextFrame = undefined;
      resolve();
    });
  });
  return nextFrame;
}

// A section can open without a window resize or a font load. Watch only until its boxes have a width.
const waitingForWidth = new Map<Element, Set<() => void>>();
let widthObserver: ResizeObserver | undefined;

function onWidth(parent: HTMLElement, callback: () => void) {
  widthObserver ??= new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) {
      if (contentRect.width > 0) {
        const callbacks = waitingForWidth.get(target);
        waitingForWidth.delete(target);
        widthObserver?.unobserve(target);
        callbacks?.forEach((measure) => measure());
      }
    }
  });

  const callbacks = waitingForWidth.get(parent) ?? new Set<() => void>();
  if (!callbacks.size) {
    waitingForWidth.set(parent, callbacks);
    widthObserver.observe(parent);
  }
  callbacks.add(callback);
  return () => {
    if (callbacks.delete(callback) && !callbacks.size && waitingForWidth.get(parent) === callbacks) {
      waitingForWidth.delete(parent);
      widthObserver?.unobserve(parent);
    }
  };
}

interface Props extends BoxProps {
  hash: string;
  noTooltip?: boolean;
  tooltipInteractive?: boolean;
  tailLength?: number;
  as?: React.ElementType;
}

const HashStringShortenDynamic = ({ hash, noTooltip, tailLength = TAIL_LENGTH, as = 'span', tooltipInteractive, ...props }: Props) => {
  const elementRef = useRef<HTMLSpanElement>(null);
  const [ measured, setMeasured ] = React.useState({ hash, text: hash });
  // The text of the previous hash says nothing about a new one, which can stay hidden and not measured for long.
  const displayedString = measured.hash === hash ? measured.text : hash;

  const calculateString = useCallback(async(parent: HTMLElement) => {
    // Check for display:none across the whole batch before any probe changes the layout.
    if (parent.checkVisibility?.() === false) {
      return;
    }
    await Promise.resolve();
    // A flex item can shrink to the last shortened text. Give it the full hash before measuring it again.
    const shadowEl = document.createElement('span');
    shadowEl.style.opacity = '0';
    shadowEl.textContent = hash;
    parent.appendChild(shadowEl);

    const parentWidth = await getWidth(parent);
    if (!parentWidth) {
      shadowEl.remove();
      return;
    }
    let text = hash;
    if (await getWidth(shadowEl) > parentWidth) {
      const tail = hash.slice(-tailLength);
      let leftI = HEAD_MIN_LENGTH;
      let rightI = hash.length - tailLength;

      while (rightI - leftI > 1) {
        const medI = ((rightI - leftI) % 2) ? leftI + (rightI - leftI + 1) / 2 : leftI + (rightI - leftI) / 2;
        const res = hash.slice(0, medI) + '...' + tail;
        shadowEl.textContent = res;
        if (await getWidth(shadowEl) < parentWidth) {
          leftI = medI;
        } else {
          rightI = medI;
        }
      }
      text = hash.slice(0, rightI - 1) + '...' + tail;
    }

    shadowEl.remove();
    return text;
  }, [ hash, tailLength ]);

  useEffect(() => {
    let cancelled = false;
    let cancelWait: (() => void) | undefined;
    const measure = async(waitForFont = true) => {
      const parent = elementRef.current?.parentElement;
      if (cancelled || !parent) {
        return;
      }
      const text = await calculateString(parent);
      if (cancelled) {
        return;
      }
      if (text === undefined) {
        cancelWait?.();
        if (typeof ResizeObserver !== 'undefined') {
          cancelWait = onWidth(parent, () => measure());
        }
        return;
      }
      setMeasured((prev) => prev.hash === hash && prev.text === text ? prev : { hash, text });
      if (waitForFont) {
        // Measuring the text can start loading its font.
        cancelWait = onFontsLoad(() => measure(false));
      }
    };

    if (document.fonts?.status === 'loading') {
      // A resize can measure this hash before the shared frame runs in a background tab.
      let measureOnFrame: typeof measure | undefined = measure;
      cancelWait = () => {
        measureOnFrame = undefined;
      };
      waitForFrame().then(() => measureOnFrame?.());
    } else {
      measure();
    }

    // in a window of another width the hash can also have another font weight, with a font file of its own
    const resizeHandler = debounce(() => {
      cancelWait?.();
      measure();
    }, 100);

    window.addEventListener('resize', resizeHandler);
    return function cleanup() {
      window.removeEventListener('resize', resizeHandler);
      resizeHandler.cancel();
      cancelled = true;
      cancelWait?.();
    };
  }, [ calculateString, hash ]);

  if (!hash) {
    return null;
  }

  const content = <chakra.span ref={ elementRef } as={ as } { ...props }>{ displayedString }</chakra.span>;
  // Until a new hash is measured, this is still about the previous one. Without its wrapper, an open tooltip of a focused link would close for good.
  const isTruncated = measured.hash !== measured.text;

  if (isTruncated && !noTooltip) {
    return (
      <LinkTextTooltip
        content={ hash }
        description={ hash }
        contentProps={{ maxW: { base: 'calc(100vw - 8px)', lg: '400px' } }}
        interactive={ tooltipInteractive }
        textRef={ elementRef }
      >
        { content }
      </LinkTextTooltip>
    );
  }

  return content;
};

// Let every hash write its next candidate before any of them reads a width.
// The reads then share one layout per step of the search, even when a font changes hundreds of hashes.
async function getWidth(el: HTMLElement) {
  await Promise.resolve();
  return el.getBoundingClientRect().width;
}

export default React.memo(HashStringShortenDynamic);
