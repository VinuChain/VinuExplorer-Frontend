import type { Placement } from '@floating-ui/dom';
import React from 'react';

import { Tooltip } from '../../chakra/tooltip';
import { useDisclosure } from '../../hooks/useDisclosure';
import { registerLinkText } from '../../utils/linkFocus';

// the time the pointer has to cross the gap between the text and an interactive tooltip,
// and the time a pen that has just left the text has for the click of its tap
const CLOSE_DELAY = 100;
// the time after a pen or a finger has tapped or left the text in which a mouse that enters is taken for one that the browser has made up
const MADE_UP_MOUSE_TIME = 1_000;
// The time for which a press of a pen or a finger counts if its end never comes. A browser may never report that a pen has left,
// for example after its side button or while it drags a link, and without a limit the text would ignore the mouse for good.
// 60 seconds is an estimate, not a measurement: longer than any real press on a text, and short enough for the text to recover by itself.
const MAX_PRESS_TIME = 60_000;

// A tap is a click with a pen or a finger. A click with a mouse counts as a hover: what it opens lasts only while the mouse is there.
// The rest is the focus and a click from the keyboard.
type OpenedBy = 'hover' | 'tap' | 'other';

const isInLink = (element: Element) => Boolean(element.closest('a[href]'));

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
  const lastTouchTimeRef = React.useRef(-Infinity);
  const wasOpenOnPressRef = React.useRef(false);
  const isReturningFocusRef = React.useRef(false);
  // whether a mouse is there that would hold the tooltip open without the focus too
  const isMouseHereRef = React.useRef(false);
  const id = React.useId();
  const [ isTruncated, setTruncated ] = React.useState(false);
  const [ isLinkText, setLinkText ] = React.useState(false);

  // when the tooltip is closed, by Escape or a click for example, the mouse has to enter again to hold the next one open
  const handleClose = React.useCallback(() => {
    isMouseHereRef.current = false;
  }, []);
  const { open, onOpen, onClose } = useDisclosure({ onClose: handleClose });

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
    setLinkText(Boolean(node && isInLink(node)));
    !truncated && closeAndKeepFocus();
    return truncated;
  }, [ closeAndKeepFocus ]);

  const checkAndOpen = React.useCallback((openedBy: OpenedBy) => {
    window.clearTimeout(closeTimeoutRef.current);
    const truncated = checkAndCloseIfFits();
    if (truncated) {
      openedByRef.current = openedBy;
      onOpen();
    }
    return truncated;
  }, [ checkAndCloseIfFits, onOpen ]);

  // Only a mouse opens the tooltip by hovering. A pen can hover too, but it works like a finger, by tapping.
  // Browsers also make up mouse events at the place of a pen or a finger, before, during and after a press, so:
  // - a mouse that enters while a pen or a finger presses the text, or right after it, does not open the tooltip;
  // - a tooltip that only a hover has opened closes when the pen leaves too: the made-up mouse does not always leave with it;
  //   a finger can't hover, so when it leaves, the tooltip still waits for the mouse;
  // - a tap keeps such a tooltip open;
  // - a tooltip that a tap has opened or kept open stays open when any pointer leaves: the next tap or a press outside closes it;
  // - a tooltip that the focus has opened stays open too, until the focus leaves. If the text is in a link and a mouse is there then,
  //   the tooltip stays for the mouse. A made-up mouse does not count, and a mouse does not count any more when a pen has left.
  const handlePointerEnter = React.useCallback((event: React.PointerEvent) => {
    const isMadeUp = event.timeStamp - lastTouchTimeRef.current < MADE_UP_MOUSE_TIME;
    const isRealMouse = event.pointerType === 'mouse' && !isMadeUp;
    // a pen does not open the tooltip, but it can come back to the text or move from it into an interactive tooltip
    const isHover = open ? event.pointerType !== 'touch' : isRealMouse;
    if (isHover && checkAndOpen(open ? openedByRef.current : 'hover') && isRealMouse) {
      isMouseHereRef.current = true;
    }
  }, [ checkAndOpen, open ]);

  const handlePointerLeave = React.useCallback((event: React.PointerEvent) => {
    const isMouse = event.pointerType === 'mouse';
    if (!isMouse) {
      lastTouchTimeRef.current = event.timeStamp;
    }
    if (event.pointerType === 'touch') {
      return;
    }
    isMouseHereRef.current = false;
    if (openedByRef.current !== 'hover') {
      return;
    }
    // a pen that can't hover leaves the text just before the click of its tap, and that click must still find the tooltip open
    if (isMouse && !interactive) {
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
    if (isTapRef.current) {
      // until the click or until the pen or the finger leaves
      lastTouchTimeRef.current = event.timeStamp + MAX_PRESS_TIME;
    }
    wasOpenOnPressRef.current = open && !(isTapRef.current && openedByRef.current === 'hover');
  }, [ childProps, open ]);

  const handleClick = React.useCallback((event: React.MouseEvent<HTMLElement>) => {
    childProps.onClick?.(event);
    // a click on a link follows it, so the link has to get the click; anywhere else a clickable parent, such as a row, must not get it
    const isLinkClick = isInLink(event.currentTarget);
    !isLinkClick && event.stopPropagation();
    // a press can move the focus to the text, which opens the tooltip just before the click,
    // so what counts is the state when the press began; a click from the keyboard has no press
    const isKeyboard = event.detail === 0;
    const isTap = !isKeyboard && isTapRef.current;
    if (isTap) {
      lastTouchTimeRef.current = event.timeStamp;
    }
    const wasOpen = isKeyboard ? open : wasOpenOnPressRef.current;
    const openedBy = isKeyboard ? 'other' : 'hover';
    isLinkClick || wasOpen ? onClose() : checkAndOpen(isTap ? 'tap' : openedBy);
  }, [ childProps, open, onClose, checkAndOpen ]);

  const handleFocus = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    childProps.onFocus?.(event);
    // The press of a pen can move the focus here, and without a click the tooltip still has to close when the pen leaves.
    // A press on a link moves the focus too, but it follows the link; the keyboard focus of links is handled below.
    !isReturningFocusRef.current && !isInLink(event.currentTarget) && checkAndOpen(open ? openedByRef.current : 'other');
  }, [ childProps, open, checkAndOpen ]);

  const closeOnFocusLeave = React.useCallback((event: { relatedTarget: EventTarget | null }) => {
    const nextFocused = event.relatedTarget as Node | null;
    const isFocusInside = childRef.current?.contains(nextFocused) || contentRef.current?.contains(nextFocused);
    if (isFocusInside) {
      return;
    }
    // Without the focus, only the pointer keeps the tooltip open: a mouse that is there when the focus of a link moves on,
    // or the pointer of a press inside an interactive tooltip, which takes the focus from the text.
    const isHeldByMouse = isMouseHereRef.current && childRef.current && isInLink(childRef.current);
    if (isHeldByMouse || contentRef.current?.matches(':hover')) {
      if (openedByRef.current === 'other') {
        openedByRef.current = 'hover';
      }
      return;
    }
    // when the whole window loses the focus, its element in the content is still the active one
    closeAndKeepFocus();
  }, [ closeAndKeepFocus ]);

  const handleBlur = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    childProps.onBlur?.(event);
    closeOnFocusLeave(event);
  }, [ childProps, closeOnFocusLeave ]);

  // the text of a link opens its tooltip when the link gets the keyboard focus
  React.useEffect(() => registerLinkText({
    ref: childRef,
    open: () => !isReturningFocusRef.current && checkAndOpen('other'),
    close: closeOnFocusLeave,
  }), [ checkAndOpen, closeOnFocusLeave ]);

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
          onClick: handleClick,
          onPointerEnter: handleTextPointerEnter,
          onPointerLeave: handleTextPointerLeave,
          onFocus: handleFocus,
          onBlur: handleBlur,
          ...(isTruncated ? { id: triggerId } : {}),
          // the name of a link has all of its text already, so a screen reader would read the same text twice
          ...(open && !isLinkText ? { 'aria-describedby': [ childProps['aria-describedby'], contentId ].filter(Boolean).join(' ') } : {}),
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
