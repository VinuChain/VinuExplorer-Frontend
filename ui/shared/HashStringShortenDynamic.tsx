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

interface Props extends BoxProps {
  hash: string;
  noTooltip?: boolean;
  tooltipInteractive?: boolean;
  tailLength?: number;
  as?: React.ElementType;
}

const HashStringShortenDynamic = ({ hash, noTooltip, tailLength = TAIL_LENGTH, as = 'span', tooltipInteractive, ...props }: Props) => {
  const elementRef = useRef<HTMLSpanElement>(null);
  const [ displayedString, setDisplayedString ] = React.useState(hash ?? '');

  const calculateString = useCallback(async() => {
    const parent = elementRef.current?.parentElement;
    if (!parent) {
      return;
    }

    const parentWidth = await getWidth(parent);
    if (parent !== elementRef.current?.parentElement) {
      return;
    }
    // A hidden section can open without a resize. Keep the full hash and still wait for any loading font.
    if (!parentWidth) {
      return hash;
    }

    let text = hash;
    const shadowEl = document.createElement('span');
    shadowEl.style.opacity = '0';
    parent.appendChild(shadowEl);
    shadowEl.textContent = hash;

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
      if (cancelled) {
        return;
      }
      const text = await calculateString();
      if (cancelled || text === undefined) {
        return;
      }
      setDisplayedString(text);
      if (waitForFont) {
        // Measuring the text can start loading its font.
        cancelWait = onFontsLoad(() => measure(false));
      }
    };

    if (document.fonts?.status === 'loading') {
      waitForFrame().then(() => measure());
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
  }, [ calculateString ]);

  if (!hash) {
    return null;
  }

  const content = <chakra.span ref={ elementRef } as={ as } { ...props }>{ displayedString }</chakra.span>;
  const isTruncated = hash.length !== displayedString.length;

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
