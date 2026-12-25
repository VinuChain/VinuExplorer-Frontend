import type { Placement } from '@floating-ui/dom';
import React from 'react';

import { Tooltip } from '../../chakra/tooltip';
import { useDisclosure } from '../../hooks/useDisclosure';

// the time the pointer has to cross the gap between the text and an interactive tooltip
const CLOSE_DELAY = 100;

export interface TruncatedTextTooltipProps {
  children: React.ReactNode;
  label: React.ReactNode;
  placement?: Placement;
  interactive?: boolean;
}

export const TruncatedTextTooltip = React.memo(({ children, label, placement, interactive }: TruncatedTextTooltipProps) => {
  const childRef = React.useRef<HTMLElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const closeTimeoutRef = React.useRef<number>(undefined);
  const wasOpenOnPressRef = React.useRef(false);
  const id = React.useId();
  const [ isTruncated, setTruncated ] = React.useState(false);
  const { open, onOpen, onClose, onOpenChange } = useDisclosure();

  // the layout read (scrollWidth) happens on every interaction, not on mount:
  // rows are rendered by the hundreds and nobody hovers most of them
  const checkAndOpen = React.useCallback(() => {
    window.clearTimeout(closeTimeoutRef.current);
    const node = childRef.current;
    const truncated = Boolean(node && node.scrollWidth > node.clientWidth);
    setTruncated(truncated);
    truncated ? onOpen() : onClose();
  }, [ onOpen, onClose ]);

  // Only a mouse hovers. After a tap browsers send made-up mouse events, sometimes with an immediate "mouseleave",
  // so a tap is handled by the click and by the press outside.
  const handlePointerEnter = React.useCallback((event: React.PointerEvent) => {
    event.pointerType === 'mouse' && checkAndOpen();
  }, [ checkAndOpen ]);

  const handlePointerLeave = React.useCallback((event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse') {
      return;
    }
    if (!interactive) {
      onClose();
      return;
    }
    window.clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = window.setTimeout(onClose, CLOSE_DELAY);
  }, [ interactive, onClose ]);

  React.useEffect(() => {
    return () => window.clearTimeout(closeTimeoutRef.current);
  }, []);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    const handlePressOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!childRef.current?.contains(target) && !contentRef.current?.contains(target)) {
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePressOutside, true);
    window.addEventListener('resize', checkAndOpen);

    return () => {
      document.removeEventListener('pointerdown', handlePressOutside, true);
      window.removeEventListener('resize', checkAndOpen);
    };
  }, [ open, onClose, checkAndOpen ]);

  // as for now it supports only one child
  // and it is not cleared how to manage case with two or more children
  const child = React.Children.only(children) as React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  const childProps = child.props;

  const handlePointerDown = React.useCallback((event: React.PointerEvent<HTMLElement>) => {
    childProps.onPointerDown?.(event);
    wasOpenOnPressRef.current = open;
  }, [ childProps, open ]);

  const handleClick = React.useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
    // a press can move the focus to the text, which opens the tooltip just before the click,
    // so what counts is the state when the press began; a click from the keyboard has no press
    const wasOpen = event.detail === 0 ? open : wasOpenOnPressRef.current;
    wasOpen ? onClose() : checkAndOpen();
  }, [ open, onClose, checkAndOpen ]);

  const handleFocus = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    childProps.onFocus?.(event);
    checkAndOpen();
  }, [ childProps, checkAndOpen ]);

  const handleBlur = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    childProps.onBlur?.(event);
    // a press inside an interactive tooltip takes the focus from the text
    if (!contentRef.current?.matches(':hover')) {
      onClose();
    }
  }, [ childProps, onClose ]);

  const handleContentClick = React.useCallback((event: React.MouseEvent) => {
    // the text can be inside a link or a clickable row, which would get the click through the React tree
    event.stopPropagation();
    if ((event.target as HTMLElement).closest('a')) {
      onClose();
    }
  }, [ onClose ]);

  const triggerId = childProps.id ?? `${ id }trigger`;
  const contentId = `${ id }content`;

  // The tooltip is rendered next to the child, not around it: a wrapper that appears after the first interaction
  // would make React create the child's element again, and the focus would be lost.
  return (
    <>
      { React.cloneElement(
        child,
        {
          ref: childRef,
          onPointerDown: handlePointerDown,
          onClick: handleClick,
          onPointerEnter: handlePointerEnter,
          onPointerLeave: handlePointerLeave,
          onFocus: handleFocus,
          onBlur: handleBlur,
          ...(isTruncated ? { id: triggerId } : {}),
          ...(open ? { 'aria-describedby': contentId } : {}),
        } as React.HTMLAttributes<HTMLElement>,
      ) }
      { isTruncated && (
        <Tooltip
          ref={ contentRef }
          ids={{ trigger: triggerId, content: contentId }}
          content={ label }
          contentProps={{
            maxW: { base: 'calc(100vw - 8px)', lg: '400px' },
            ...(interactive ? {
              style: { pointerEvents: 'auto' },
              onPointerEnter: handlePointerEnter,
              onPointerLeave: handlePointerLeave,
              onClick: handleContentClick,
            } : {}),
          }}
          positioning={{ placement }}
          open={ open }
          onOpenChange={ onOpenChange }
          closeOnScroll={ false }
        />
      ) }
    </>
  );
});
