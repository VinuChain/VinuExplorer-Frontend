import React from 'react';

import type { TooltipProps } from 'toolkit/chakra/tooltip';
import { Tooltip } from 'toolkit/chakra/tooltip';
import { describeLink, registerLinkText } from 'toolkit/utils/linkFocus';

// The library asks to close a tooltip when something scrolls too, but it never says why it asks. So this keeps the last scroll event, which has
// a phase only while its listeners get it. This listener is the first one: the library adds its own later, for each tooltip that opens.
// The library does not ask in its listener itself, but in a microtask. After each listener of a real scroll, the browser runs the microtasks,
// so the request still comes before the event ends. If the library ever waited longer, a scroll would close a tooltip that the focus holds.
let lastScroll: Event | undefined;
const handleScroll = (event: Event) => {
  lastScroll = event;
};
if (typeof window !== 'undefined') {
  window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
  window.visualViewport?.addEventListener('scroll', handleScroll, { capture: true, passive: true });
}
const isScrolling = () => Boolean(lastScroll?.eventPhase);

interface LinkDescriptionProps {
  textRef: React.RefObject<HTMLElement | null>;
  children: string;
}

// It is rendered inside the content of the tooltip, so the link names it only while the tooltip is in the page.
// It is hidden, so somebody who reads the tooltip itself does not get it too, but a link can still be described by it.
const LinkDescription = ({ textRef, children }: LinkDescriptionProps) => {
  const id = React.useId();

  // the cleanup of a layout effect runs before the element is removed, the one of a normal effect would run after it
  React.useLayoutEffect(() => {
    const link = textRef.current?.closest('a');
    return link ? describeLink(link, id) : undefined;
  }, [ textRef, id ]);

  return <span id={ id } hidden>{ children }</span>;
};

interface State {
  // what holds the tooltip open; nothing if it is closed
  openedBy?: 'pointer' | 'focus';
  // "here" means that the pointer would hold the tooltip open without the focus too.
  // The library asks to close every tooltip a moment after the pointer has left, and does not ask again until the pointer is back.
  // "leaving" means that it is going to ask, "left" that it has asked.
  pointer?: 'here' | 'leaving' | 'left';
}

const CLOSED: State = {};

interface Props extends Pick<TooltipProps, 'content' | 'contentProps' | 'triggerProps' | 'interactive' | 'disabled'> {
  children: React.ReactElement;
  // what the tooltip says and the link does not, for a screen reader
  description: string;
  // gets the element of the text, for content that depends on it
  textRef?: React.RefObject<HTMLElement | null>;
}

// The tooltip of a text that can be inside a link: it opens on hover, and also when the link gets the keyboard focus.
// It is for tooltips that say more than the text, so then the link also gets a description for a screen reader.
const LinkTextTooltip = ({ children, content, description, contentProps, triggerProps, disabled, textRef, ...rest }: Props) => {
  const ownRef = React.useRef<HTMLElement>(null);
  const childRef = textRef ?? ownRef;
  const contentRef = React.useRef<HTMLDivElement>(null);
  const [ { openedBy }, setState ] = React.useState(CLOSED);

  // The library does not say that a pointer comes while the tooltip is open. Only one that moves counts, as in the library:
  // when the page scrolls to the link, the text can also come to a mouse that nobody uses.
  const handlePointerMove = React.useCallback(() => {
    setState((state) => state.openedBy === 'focus' && !state.pointer ? { ...state, pointer: 'here' } : state);
  }, []);

  const handlePointerLeave = React.useCallback(() => {
    setState((state) => state.openedBy && state.pointer !== 'left' ? { ...state, pointer: 'leaving' } : state);
  }, []);

  // the library does not say either that the pointer comes to the content
  const handleContentPointerEnter = React.useCallback(() => {
    setState((state) => state.openedBy ? { ...state, pointer: 'here' } : state);
  }, []);

  const handleOpenChange = React.useCallback(({ open }: { open: boolean }) => {
    const isScroll = isScrolling();
    setState((state) => {
      if (open) {
        return { openedBy: state.openedBy ?? 'pointer', pointer: 'here' };
      }
      // the browser itself scrolls to a link that gets the focus
      if (state.openedBy === 'focus' && isScroll) {
        return state;
      }
      // the tooltip stays open for the focus, even if the focus has come after the pointer has left
      return state.openedBy === 'focus' && state.pointer === 'leaving' ? { openedBy: 'focus', pointer: 'left' } : CLOSED;
    });
  }, []);

  // after the pointer has left, the library no longer listens for Escape
  React.useEffect(() => {
    if (openedBy !== 'focus') {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setState(CLOSED);
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [ openedBy ]);

  React.useEffect(() => {
    if (disabled) {
      return;
    }

    return registerLinkText({
      ref: childRef,
      open: () => {
        setState((state) => ({ ...state, openedBy: 'focus' }));
        return true;
      },
      close: () => {
        // a press inside an interactive tooltip takes the focus from the link; the finger that made it can have left already
        const isPressInside = contentRef.current?.matches(':hover');
        setState((state) => {
          if (state.openedBy !== 'focus') {
            return state;
          }
          // without the focus, only the pointer keeps the tooltip open
          return isPressInside || state.pointer === 'here' ? { openedBy: 'pointer', pointer: 'here' } : CLOSED;
        });
      },
    });
  }, [ childRef, disabled ]);

  return (
    <Tooltip
      { ...rest }
      ref={ contentRef }
      content={ (
        <>
          { content }
          { openedBy === 'focus' && <LinkDescription textRef={ childRef }>{ description }</LinkDescription> }
        </>
      ) }
      contentProps={{ ...contentProps, onPointerEnter: handleContentPointerEnter, onPointerLeave: handlePointerLeave }}
      triggerProps={{ ...triggerProps, onPointerMove: handlePointerMove, onPointerLeave: handlePointerLeave }}
      disabled={ disabled }
      open={ openedBy !== undefined }
      onOpenChange={ handleOpenChange }
    >
      { React.cloneElement(children, { ref: childRef } as React.RefAttributes<HTMLElement>) }
    </Tooltip>
  );
};

export default LinkTextTooltip;
