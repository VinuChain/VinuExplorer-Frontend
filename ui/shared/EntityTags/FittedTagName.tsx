import { Box } from '@chakra-ui/react';
import React, { useLayoutEffect, useRef, useState } from 'react';

// Shrinks a long tag name to fit its slot, so it stays readable in full.
// Below this scale the name is cut off with an ellipsis instead.
const FITTED_MIN_SCALE = 0.7;

interface Props {
  text?: string;
  // Rendered as HTML in place of `text`. Pass the output of highlightText.
  html?: string;
}

const FittedTagName = React.memo(({ text, html }: Props) => {
  const wrapperRef = useRef<HTMLSpanElement | null>(null);
  const innerRef = useRef<HTMLSpanElement | null>(null);
  const [ scale, setScale ] = useState(1);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const inner = innerRef.current;
    if (!wrapper || !inner) return;

    let rafId: number | undefined;

    const measure = () => {
      const containerWidth = wrapper.clientWidth;
      const textWidth = inner.scrollWidth;
      if (containerWidth <= 0 || textWidth <= 0) return;
      const next = textWidth > containerWidth ?
        Math.max(FITTED_MIN_SCALE, containerWidth / textWidth) :
        1;
      // Small changes are skipped, except the last step to the minimum, which turns the ellipsis on.
      setScale((prev) => (next === FITTED_MIN_SCALE || Math.abs(prev - next) > 0.005 ? next : prev));
    };

    const scheduleMeasure = () => {
      if (rafId !== undefined) {
        window.cancelAnimationFrame(rafId);
      }
      rafId = window.requestAnimationFrame(measure);
    };

    scheduleMeasure();

    // The slot can change without a window resize (sidebar toggle), and the text when a font loads.
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(wrapper);
    observer.observe(inner);

    return () => {
      observer.disconnect();
      if (rafId !== undefined) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [ text, html ]);

  const willOverflow = scale <= FITTED_MIN_SCALE;

  const innerProps = html ?
    { dangerouslySetInnerHTML: { __html: html } } :
    {};

  // A cut-off name needs a title, because EntityTagTooltip only opens for tags with popover metadata.
  const fullTextTitle = !html && willOverflow && text ? text : undefined;

  return (
    <Box
      as="span"
      ref={ wrapperRef }
      display="block"
      overflow="hidden"
      minW={ 0 }
      lineHeight="1.25"
      title={ fullTextTitle }
    >
      <Box
        as="span"
        ref={ innerRef }
        display="inline-block"
        transform={ scale < 1 ? `scale(${ scale })` : undefined }
        transformOrigin="left center"
        whiteSpace="nowrap"
        overflow={ willOverflow ? 'hidden' : 'visible' }
        textOverflow={ willOverflow ? 'ellipsis' : 'clip' }
        // The limit applies before the scale does, so it is larger than the slot.
        maxW={ willOverflow ? `${ 100 / FITTED_MIN_SCALE }%` : undefined }
        { ...innerProps }
      >
        { html ? null : text }
      </Box>
    </Box>
  );
});

FittedTagName.displayName = 'FittedTagName';

export default FittedTagName;
