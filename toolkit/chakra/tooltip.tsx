import { Tooltip as ChakraTooltip, Portal, useTooltipContext } from '@chakra-ui/react';
import { useClickAway } from '@uidotdev/usehooks';
import * as React from 'react';

import config from 'configs/app';
import useIsMobile from 'lib/hooks/useIsMobile';

export interface TooltipProps extends ChakraTooltip.RootProps {
  // without children there is no trigger: the caller controls `open` and passes the id of its own element in `ids.trigger`
  children?: React.ReactNode;
  selected?: boolean;
  showArrow?: boolean;
  portalled?: boolean;
  portalRef?: React.RefObject<HTMLElement>;
  content: React.ReactNode;
  contentProps?: ChakraTooltip.ContentProps;
  triggerProps?: ChakraTooltip.TriggerProps;
  disabled?: boolean;
  disableOnMobile?: boolean;
}

// the place of the focused element inside the trigger
interface FocusPosition {
  index: number;
  tagNames: string;
}

const getElements = (root: HTMLElement) => [ root, ...root.querySelectorAll<HTMLElement>('*') ];

const getTagNames = (elements: Array<HTMLElement>) => elements.map((element) => element.tagName).join();

const getFocusPosition = (trigger: HTMLElement | null): FocusPosition | null => {
  if (!trigger?.contains(document.activeElement)) {
    return null;
  }
  const elements = getElements(trigger);
  return { index: elements.findIndex((element) => element === document.activeElement), tagNames: getTagNames(elements) };
};

// does nothing if something else has got the focus, or if the new trigger does not have the same elements inside
const restoreFocus = (trigger: HTMLElement | null, { index, tagNames }: FocusPosition) => {
  const elements = trigger ? getElements(trigger) : [];
  if (document.activeElement === document.body && getTagNames(elements) === tagNames) {
    elements[index].focus({ preventScroll: true });
  }
};

// Chakra ignores the pointer while the tooltip is disabled. A tooltip that was opened by a hover then never learns that the pointer has left,
// and it would ignore the first hover after it is enabled again. This component tells it so, once, when it mounts.
const TooltipPointerReset = () => {
  const { onPointerLeave } = useTooltipContext().getTriggerProps();
  const onPointerLeaveRef = React.useRef(onPointerLeave);

  React.useEffect(() => {
    onPointerLeaveRef.current?.({} as React.PointerEvent<HTMLButtonElement>);
  }, []);

  return null;
};

export const Tooltip = React.forwardRef<HTMLDivElement, TooltipProps>(
  function Tooltip(props, ref) {
    const {
      showArrow: showArrowProp,
      onOpenChange,
      variant,
      selected,
      children,
      disabled,
      disableOnMobile,
      portalled = true,
      content,
      contentProps,
      portalRef,
      defaultOpen = false,
      lazyMount = true,
      unmountOnExit = true,
      triggerProps,
      closeDelay = 100,
      openDelay = 100,
      interactive,
      open: openProp,
      ...rest
    } = props;

    const [ openState, setOpenState ] = React.useState<boolean>(defaultOpen);
    const open = openProp ?? openState;
    const [ focusPosition, setFocusPosition ] = React.useState<FocusPosition | null>();
    const timeoutRef = React.useRef<number | null>(null);

    const isMobile = useIsMobile();
    const isDisabled = Boolean(disabled || (disableOnMobile && isMobile));
    const wasDisabledRef = React.useRef(isDisabled);
    // Chakra opens the tooltip on hover and on keyboard focus
    const isOpenedByChakraRef = React.useRef(false);
    const isOpeningTapRef = React.useRef(false);

    const handleOpenChange = React.useCallback((details: { open: boolean }) => {
      setOpenState(details.open);
      onOpenChange?.(details);
    }, [ onOpenChange ]);

    const handleChakraOpenChange = React.useCallback((details: { open: boolean }) => {
      isOpenedByChakraRef.current = details.open;
      handleOpenChange(details);
    }, [ handleOpenChange ]);

    const handleOpenChangeManual = React.useCallback((nextOpen: boolean) => {
      timeoutRef.current && window.clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => {
        isOpenedByChakraRef.current = false;
        handleOpenChange({ open: nextOpen });
      }, nextOpen ? openDelay : closeDelay);
    }, [ closeDelay, openDelay, handleOpenChange ]);

    const handleClickAway = React.useCallback((event: Event) => {
      if (interactive) {
        const closest = (event.target as HTMLElement)?.closest('.chakra-tooltip__positioner');
        if (closest) {
          return;
        }
      }

      handleOpenChangeManual(false);
    }, [ interactive, handleOpenChangeManual ]);

    const triggerRef: React.RefObject<HTMLButtonElement | null> = useClickAway<HTMLButtonElement>(handleClickAway);

    // A pen hovers before it touches the trigger, so the tooltip can open before the press or during it.
    // Such a tap keeps the tooltip open, and only the next one closes it.
    const handleTriggerPointerDown = React.useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
      const hasKeyboardFocus = event.currentTarget.contains(document.activeElement) && document.activeElement?.matches(':focus-visible');
      const isOpenedByHover = isOpenedByChakraRef.current && !hasKeyboardFocus;
      isOpeningTapRef.current = event.pointerType === 'pen' && (!open || isOpenedByHover);
    }, [ open ]);

    const handleTriggerClick = React.useCallback((event: React.MouseEvent) => {
      // a click from the keyboard has no press
      if (event.detail > 0 && open && isOpeningTapRef.current) {
        isOpenedByChakraRef.current = false;
        return;
      }
      handleOpenChangeManual(!open);
    }, [ handleOpenChangeManual, open ]);

    const handleContentClick = React.useCallback((event: React.MouseEvent<HTMLDivElement>) => {
      // otherwise, the event will be propagated to the trigger
      // and if the trigger is a link, navigation will be triggered
      event.stopPropagation();

      if (interactive) {
        const closestLink = (event.target as HTMLElement)?.closest('a');
        if (closestLink) {
          handleOpenChangeManual(false);
        }
      }
    }, [ interactive, handleOpenChangeManual ]);

    React.useEffect(() => {
      return () => {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
      };
    }, []);

    // A tooltip that becomes disabled closes at once, and nothing opens or closes it later.
    // This is a layout effect, because a pending timer could still fire before a passive one.
    React.useLayoutEffect(() => {
      const hasBecomeDisabled = isDisabled && !wasDisabledRef.current;
      wasDisabledRef.current = isDisabled;
      if (hasBecomeDisabled) {
        timeoutRef.current && window.clearTimeout(timeoutRef.current);
        open && handleOpenChange({ open: false });
      }
    }, [ isDisabled, open, handleOpenChange ]);

    // The child moves into the trigger when the tooltip is enabled for the first time, and it stays there when the tooltip is disabled later:
    // each move makes React create the child's elements again, and a focused one would lose the focus.
    // To keep it in that first move too, the child is rendered once more in its old place, to see if the focus is inside it.
    // That is needed only if something on the page has the focus.
    const isWrappedRef = React.useRef(!isDisabled);
    const isWrapped = isWrappedRef.current || focusPosition !== undefined || (
      !isDisabled && (!React.isValidElement(children) || !document.activeElement || document.activeElement === document.body)
    );

    React.useLayoutEffect(() => {
      if (isWrapped) {
        isWrappedRef.current = true;
      } else if (!isDisabled) {
        setFocusPosition(getFocusPosition(triggerRef.current));
      }
      if (focusPosition) {
        restoreFocus(triggerRef.current, focusPosition);
        setFocusPosition(null);
      }
    }, [ isDisabled, isWrapped, focusPosition, triggerRef ]);

    if (!isWrapped && isDisabled) {
      return children;
    }

    if (!isWrapped) {
      const child = children as React.ReactElement<React.RefAttributes<HTMLButtonElement>>;
      const childOwnRef = child.props.ref;
      return React.cloneElement(child, {
        ref: (node) => {
          triggerRef.current = node;
          if (typeof childOwnRef === 'function') {
            return childOwnRef(node);
          }
          childOwnRef && (childOwnRef.current = node);
        },
      });
    }

    const isOpen = open && !isDisabled;
    const isEnabledAgain = isWrappedRef.current && wasDisabledRef.current && !isDisabled;

    const defaultShowArrow = variant === 'popover' ? false : true;
    const showArrow = showArrowProp !== undefined ? showArrowProp : defaultShowArrow;

    const positioning = {
      ...rest.positioning,
      overflowPadding: 4,
      offset: {
        mainAxis: 4,
        ...rest.positioning?.offset,
      },
    };

    return (
      <ChakraTooltip.Root
        openDelay={ openDelay }
        // FIXME: chakra closes tooltip too fast, so Playwright is not able to make a screenshot of its content
        // so we need to increase the close delay in Playwright environment
        closeDelay={ config.app.isPw ? 10_000 : closeDelay }
        open={ isOpen }
        onOpenChange={ isDisabled ? undefined : handleChakraOpenChange }
        disabled={ isDisabled }
        closeOnClick={ false }
        closeOnPointerDown={ false }
        variant={ variant }
        lazyMount={ lazyMount }
        unmountOnExit={ unmountOnExit }
        interactive={ interactive }
        { ...rest }
        positioning={ positioning }
      >
        { isEnabledAgain && <TooltipPointerReset/> }
        { children && (
          <ChakraTooltip.Trigger
            ref={ isOpen || focusPosition ? triggerRef : null }
            asChild
            onPointerDown={ isDisabled ? undefined : handleTriggerPointerDown }
            onClick={ isMobile && !isDisabled ? handleTriggerClick : undefined }
            { ...triggerProps }
          >
            { children }
          </ChakraTooltip.Trigger>
        ) }
        <Portal disabled={ !portalled } container={ portalRef }>
          <ChakraTooltip.Positioner>
            <ChakraTooltip.Content
              ref={ ref }
              onClick={ interactive ? handleContentClick : undefined }
              // a tooltip that becomes disabled disappears at once, without the closing animation
              hidden={ isDisabled || undefined }
              { ...(selected ? { 'data-selected': true } : {}) }
              { ...contentProps }
            >
              { showArrow && (
                <ChakraTooltip.Arrow>
                  <ChakraTooltip.ArrowTip/>
                </ChakraTooltip.Arrow>
              ) }
              { content }
            </ChakraTooltip.Content>
          </ChakraTooltip.Positioner>
        </Portal>
      </ChakraTooltip.Root>
    );
  },
);
