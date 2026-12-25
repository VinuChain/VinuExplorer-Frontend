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

interface Props extends Pick<TooltipProps, 'content' | 'contentProps' | 'triggerProps' | 'interactive' | 'disabled'> {
  children: React.ReactElement;
  // gets the element of the text, for content that depends on it
  textRef?: React.RefObject<HTMLElement | null>;
}

// The tooltip of a text that can be inside a link: it opens on hover, and also when the link gets the keyboard focus.
// It is for tooltips that say more than the text, so then it also describes the link to a screen reader.
const LinkTextTooltip = ({ children, content, disabled, textRef, ...rest }: Props) => {
  const ownRef = React.useRef<HTMLElement>(null);
  const childRef = textRef ?? ownRef;
  const contentRef = React.useRef<HTMLDivElement>(null);
  const contentId = React.useId();
  const [ openedBy, setOpenedBy ] = React.useState<'pointer' | 'focus'>();

  const handleOpenChange = React.useCallback(({ open }: { open: boolean }) => {
    // a tooltip opened by the focus stays so while the pointer comes and goes
    setOpenedBy((current) => open ? current ?? 'pointer' : undefined);
  }, []);

  React.useEffect(() => {
    if (disabled) {
      return;
    }

    return registerLinkText({
      ref: childRef,
      open: () => {
        setOpenedBy('focus');
        return true;
      },
      close: () => {
        // a press inside an interactive tooltip takes the focus from the link
        if (!contentRef.current?.matches(':hover')) {
          setOpenedBy((current) => current === 'focus' ? undefined : current);
        }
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
