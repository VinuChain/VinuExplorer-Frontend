import type { Placement } from '@floating-ui/dom';
import React from 'react';

import { Tooltip } from '../../chakra/tooltip';
import { useDisclosure } from '../../hooks/useDisclosure';

// the time the pointer has to cross the gap between the text and an interactive tooltip
const CLOSE_DELAY = 100;
// the time after a tap in which a mouse event on the text is taken for one that the browser has made up
const MADE_UP_MOUSE_TIME = 1_000;

// a tap is a click with a pen or a finger
type OpenedBy = 'hover' | 'tap' | 'other';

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
  const openedByRef = React.useRef<OpenedBy>('other');
  const isTapRef = React.useRef(false);
  const lastTapTimeRef = React.useRef(-Infinity);
  const wasOpenOnPressRef = React.useRef(false);
  const isReturningFocusRef = React.useRef(false);
  const id = React.useId();
  const [ isTruncated, setTruncated ] = React.useState(false);
  const { open, onOpen, onClose } = useDisclosure();

  // the content is removed when the tooltip closes, so a focus inside it goes back to the text, without opening the tooltip again
  const closeAndKeepFocus = React.useCallback(() => {
    if (contentRef.current?.contains(document.activeElement)) {
      isReturningFocusRef.current = true;
      childRef.current?.focus({ preventScroll: true });
      isReturningFocusRef.current = false;
    }
    onClose();
  }, [ onClose ]);

  // the layout read (scrollWidth) happens on every interaction, not on mount:
  // rows are rendered by the hundreds and nobody hovers most of them
  const checkAndCloseIfFits = React.useCallback(() => {
    const node = childRef.current;
    const truncated = Boolean(node && node.scrollWidth > node.clientWidth);
    setTruncated(truncated);
    !truncated && closeAndKeepFocus();
    return truncated;
  }, [ closeAndKeepFocus ]);

  const checkAndOpen = React.useCallback((openedBy: OpenedBy) => {
    window.clearTimeout(closeTimeoutRef.current);
    if (checkAndCloseIfFits()) {
      openedByRef.current = openedBy;
      onOpen();
    }
  }, [ checkAndCloseIfFits, onOpen ]);

  // Only a mouse opens the tooltip by hovering. A pen can hover too, but it works like a finger, by tapping.
  // Browsers also make up mouse events at the place of a pen or a finger, before the press or after the tap, so:
  // - a tap keeps a tooltip open that only a hover has opened;
  // - without a tap, such a tooltip closes when the pen leaves: the made-up mouse does not always leave with it;
  // - a tooltip that a tap has opened stays open when the mouse or the pen leaves: the next tap or a press outside closes it;
  // - a mouse that enters right after a tap does not open the tooltip again.
  const handlePointerEnter = React.useCallback((event: React.PointerEvent) => {
    const isMadeUp = event.timeStamp - lastTapTimeRef.current < MADE_UP_MOUSE_TIME;
    const isHover = event.pointerType === 'mouse' && !isMadeUp;
    // a pen does not open the tooltip, but it can move from the text into an interactive one
    if (isHover || (open && event.pointerType === 'pen')) {
      checkAndOpen(open ? openedByRef.current : 'hover');
    }
  }, [ checkAndOpen, open ]);

  const handlePointerLeave = React.useCallback((event: React.PointerEvent) => {
    const openedBy = openedByRef.current;
    const isClosing = event.pointerType === 'mouse' ? openedBy !== 'tap' : event.pointerType === 'pen' && openedBy === 'hover';
    if (!isClosing) {
      return;
    }
    if (!interactive) {
      closeAndKeepFocus();
      return;
    }
    window.clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = window.setTimeout(closeAndKeepFocus, CLOSE_DELAY);
  }, [ interactive, closeAndKeepFocus ]);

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
    window.addEventListener('resize', checkAndCloseIfFits);

    return () => {
      document.removeEventListener('pointerdown', handlePressOutside, true);
      window.removeEventListener('resize', checkAndCloseIfFits);
    };
  }, [ open, onClose, checkAndCloseIfFits ]);

  // as for now it supports only one child
  // and it is not cleared how to manage case with two or more children
  const child = React.Children.only(children) as React.ReactElement<React.HTMLAttributes<HTMLElement> & React.RefAttributes<HTMLElement>>;
  const childProps = child.props;
  const childOwnRef = childProps.ref;

  // it changes only together with the child's own ref, otherwise React would detach and attach that one on every render
  const mergedRef = React.useCallback((node: HTMLElement | null) => {
    childRef.current = node;
    if (typeof childOwnRef !== 'function') {
      childOwnRef && (childOwnRef.current = node);
      return;
    }
    const cleanup = childOwnRef(node);
    // React calls the cleanup function of a ref, if there is one, instead of the ref with `null`
    return typeof cleanup === 'function' ? () => {
      childRef.current = null;
      cleanup();
    } : undefined;
  }, [ childOwnRef ]);

  const handleTextPointerEnter = React.useCallback((event: React.PointerEvent<HTMLElement>) => {
    childProps.onPointerEnter?.(event);
    handlePointerEnter(event);
  }, [ childProps, handlePointerEnter ]);

  const handleTextPointerLeave = React.useCallback((event: React.PointerEvent<HTMLElement>) => {
    childProps.onPointerLeave?.(event);
    handlePointerLeave(event);
  }, [ childProps, handlePointerLeave ]);

  const handlePointerDown = React.useCallback((event: React.PointerEvent<HTMLElement>) => {
    childProps.onPointerDown?.(event);
    isTapRef.current = event.pointerType !== 'mouse';
    wasOpenOnPressRef.current = open && !(isTapRef.current && openedByRef.current === 'hover');
  }, [ childProps, open ]);

  // A tap counts from the moment the pen is lifted: a pen that can't hover leaves the text before the click.
  // It does not count from the press, because a pen that slides off the text makes no click.
  const handlePointerUp = React.useCallback((event: React.PointerEvent<HTMLElement>) => {
    childProps.onPointerUp?.(event);
    if (event.pointerType !== 'mouse' && !wasOpenOnPressRef.current) {
      openedByRef.current = 'tap';
    }
  }, [ childProps ]);

  const handleClick = React.useCallback((event: React.MouseEvent<HTMLElement>) => {
    childProps.onClick?.(event);
    event.stopPropagation();
    // a press can move the focus to the text, which opens the tooltip just before the click,
    // so what counts is the state when the press began; a click from the keyboard has no press
    const isKeyboard = event.detail === 0;
    const isTap = !isKeyboard && isTapRef.current;
    if (isTap) {
      lastTapTimeRef.current = event.timeStamp;
    }
    const wasOpen = isKeyboard ? open : wasOpenOnPressRef.current;
    wasOpen ? onClose() : checkAndOpen(isTap ? 'tap' : 'other');
  }, [ childProps, open, onClose, checkAndOpen ]);

  const handleFocus = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    childProps.onFocus?.(event);
    !isReturningFocusRef.current && checkAndOpen('other');
  }, [ childProps, checkAndOpen ]);

  const closeOnFocusLeave = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    const isFocusInside = childRef.current?.contains(event.relatedTarget) || contentRef.current?.contains(event.relatedTarget);
    // a press inside an interactive tooltip takes the focus from the text
    if (!isFocusInside && !contentRef.current?.matches(':hover')) {
      // when the whole window loses the focus, its element in the content is still the active one
      closeAndKeepFocus();
    }
  }, [ closeAndKeepFocus ]);

  const handleBlur = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    childProps.onBlur?.(event);
    closeOnFocusLeave(event);
  }, [ childProps, closeOnFocusLeave ]);

  const handleContentClick = React.useCallback((event: React.MouseEvent) => {
    // the text can be inside a link or a clickable row, which would get the click through the React tree
    event.stopPropagation();
    if ((event.target as HTMLElement).closest('a')) {
      closeAndKeepFocus();
    }
  }, [ closeAndKeepFocus ]);

  // the tooltip itself asks only to close: on Escape, or when another tooltip opens
  const handleOpenChange = React.useCallback((details: { open: boolean }) => {
    !details.open && closeAndKeepFocus();
  }, [ closeAndKeepFocus ]);

  const triggerId = childProps.id ?? `${ id }trigger`;
  const contentId = `${ id }content`;

  // The tooltip is rendered next to the child, not around it: a wrapper that appears after the first interaction
  // would make React create the child's element again, and the focus would be lost.
  return (
    <>
      { React.cloneElement(
        child,
        {
          ref: mergedRef,
          onPointerDown: handlePointerDown,
          onPointerUp: handlePointerUp,
          onClick: handleClick,
          onPointerEnter: handleTextPointerEnter,
          onPointerLeave: handleTextPointerLeave,
          onFocus: handleFocus,
          onBlur: handleBlur,
          ...(isTruncated ? { id: triggerId } : {}),
          ...(open ? { 'aria-describedby': [ childProps['aria-describedby'], contentId ].filter(Boolean).join(' ') } : {}),
        } as typeof childProps,
      ) }
      { isTruncated && (
        <Tooltip
          ref={ contentRef }
          ids={{ trigger: triggerId, content: contentId }}
          content={ label }
          contentProps={{
            maxW: { base: 'calc(100vw - 8px)', lg: '400px' },
            onBlur: closeOnFocusLeave,
            ...(interactive ? {
              style: { pointerEvents: 'auto' },
              onPointerEnter: handlePointerEnter,
              onPointerLeave: handlePointerLeave,
              onClick: handleContentClick,
            } : {}),
          }}
          positioning={{ placement }}
          open={ open }
          onOpenChange={ handleOpenChange }
          closeOnScroll={ false }
        />
      ) }
    </>
  );
});
