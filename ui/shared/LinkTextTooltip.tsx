import React from 'react';

import type { TooltipProps } from 'toolkit/chakra/tooltip';
import { Tooltip } from 'toolkit/chakra/tooltip';
import { describeLink, registerLinkText } from 'toolkit/utils/linkFocus';

interface LinkDescriptionProps {
  textRef: React.RefObject<HTMLElement | null>;
  contentId: string;
}

// It is rendered inside the content of the tooltip, so the link names the content only while that is in the page.
const LinkDescription = ({ textRef, contentId }: LinkDescriptionProps) => {
  // the cleanup of a layout effect runs before the content is removed, the one of a normal effect would run after it
  React.useLayoutEffect(() => {
    const link = textRef.current?.closest('a');
    return link ? describeLink(link, contentId) : undefined;
  }, [ textRef, contentId ]);

  return null;
};

interface State {
  // what holds the tooltip open; nothing if it is closed
  openedBy?: 'pointer' | 'focus';
  // The library asks to close every tooltip a moment after the pointer has left, and does not ask again until the pointer is back.
  // "leaving" means that it is going to ask, "left" that it has asked.
  pointer?: 'leaving' | 'left';
}

const CLOSED: State = {};

interface Props extends Pick<TooltipProps, 'content' | 'contentProps' | 'triggerProps' | 'interactive' | 'disabled'> {
  children: React.ReactElement;
  // gets the element of the text, for content that depends on it
  textRef?: React.RefObject<HTMLElement | null>;
}

// The tooltip of a text that can be inside a link: it opens on hover, and also when the link gets the keyboard focus.
// It is for tooltips that say more than the text, so then it also describes the link to a screen reader.
const LinkTextTooltip = ({ children, content, contentProps, triggerProps, disabled, textRef, ...rest }: Props) => {
  const ownRef = React.useRef<HTMLElement>(null);
  const childRef = textRef ?? ownRef;
  const contentRef = React.useRef<HTMLDivElement>(null);
  const contentId = React.useId();
  const [ { openedBy }, setState ] = React.useState(CLOSED);

  const handlePointerLeave = React.useCallback(() => {
    setState((state) => state.openedBy && !state.pointer ? { ...state, pointer: 'leaving' } : state);
  }, []);

  // the library does not say that the pointer is back if it comes to the content
  const handleContentPointerEnter = React.useCallback(() => {
    setState((state) => state.pointer ? { openedBy: state.openedBy } : state);
  }, []);

  const handleOpenChange = React.useCallback(({ open }: { open: boolean }) => {
    setState((state) => {
      if (open) {
        return { openedBy: state.openedBy ?? 'pointer' };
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
        // a press inside an interactive tooltip takes the focus from the link, and then only the pointer keeps the tooltip open
        const nextState: State = contentRef.current?.matches(':hover') ? { openedBy: 'pointer' } : CLOSED;
        setState((state) => state.openedBy === 'focus' ? nextState : state);
      },
    });
  }, [ childRef, disabled ]);

  return (
    <Tooltip
      { ...rest }
      ref={ contentRef }
      ids={{ content: contentId }}
      content={ (
        <>
          { content }
          { openedBy === 'focus' && <LinkDescription textRef={ childRef } contentId={ contentId }/> }
        </>
      ) }
      contentProps={{ ...contentProps, onPointerEnter: handleContentPointerEnter, onPointerLeave: handlePointerLeave }}
      triggerProps={{ ...triggerProps, onPointerLeave: handlePointerLeave }}
      disabled={ disabled }
      open={ openedBy !== undefined }
      onOpenChange={ handleOpenChange }
      // the browser scrolls to a link that gets the focus, which must not close its tooltip
      closeOnScroll={ openedBy !== 'focus' }
    >
      { React.cloneElement(children, { ref: childRef } as React.RefAttributes<HTMLElement>) }
    </Tooltip>
  );
};

export default LinkTextTooltip;
