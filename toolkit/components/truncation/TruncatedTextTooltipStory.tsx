import { chakra } from '@chakra-ui/react';
import React from 'react';

import { TruncatedTextTooltip } from './TruncatedTextTooltip';

interface Props {
  interactive?: boolean;
}

interface TruncatedTextTooltipStoryProps extends Props {
  hasButtonAfter?: boolean;
  isPlainText?: boolean;
  isInLink?: boolean;
}

const TEXT_STYLES = { display: 'block', maxW: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const;

// test story: text that fits only when the viewport is wide; it can take the focus, unless it is plain text
// the space above keeps it clear of the page corner, where a tooltip is drawn for a moment before it gets its position
export const TruncatedTextTooltipStory = ({ interactive, hasButtonAfter, isPlainText, isInLink }: TruncatedTextTooltipStoryProps) => {
  const text = (
    <TruncatedTextTooltip
      label={ <span>full text <a href="#details">details</a></span> }
      interactive={ interactive }
    >
      { isPlainText ?
        <chakra.span { ...TEXT_STYLES }>a long text that does not fit</chakra.span> :
        <chakra.button { ...TEXT_STYLES }>a long text that does not fit</chakra.button> }
    </TruncatedTextTooltip>
  );

  return (
    <chakra.div w="40vw" p={ 2 } pt="80px">
      { isInLink ? <a href="#target">{ text }</a> : text }
      { hasButtonAfter && <button>after</button> }
    </chakra.div>
  );
};

// test story: text with its own id, description, ref and handlers inside a clickable parent; it shows the events that the text and the parent get
export const TruncatedTextTooltipOwnPropsStory = ({ interactive }: Props) => {
  const [ events, setEvents ] = React.useState<Array<string>>([]);
  const attachCountRef = React.useRef(0);

  // the count is written to the element, because a state change on every attachment could render forever
  const handleRef = React.useCallback((node: HTMLButtonElement | null) => {
    if (node) {
      attachCountRef.current += 1;
      node.dataset.attached = String(attachCountRef.current);
    }
  }, []);

  const handleTextEvent = React.useCallback((event: React.SyntheticEvent) => {
    setEvents((prev) => [ ...prev, event.type ]);
  }, []);

  const handleParentClick = React.useCallback(() => {
    setEvents((prev) => [ ...prev, 'parent' ]);
  }, []);

  return (
    <chakra.div w="40vw" p={ 2 } pt="80px" onClick={ handleParentClick }>
      <TruncatedTextTooltip
        label={ <span>full text <a href="#details">details</a></span> }
        interactive={ interactive }
      >
        <chakra.button
          ref={ handleRef }
          id="own-id"
          aria-describedby="own-hint"
          onPointerEnter={ handleTextEvent }
          onPointerLeave={ handleTextEvent }
          onClick={ handleTextEvent }
          display="block"
          maxW="100%"
          overflow="hidden"
          textOverflow="ellipsis"
          whiteSpace="nowrap"
        >
          a long text that does not fit
        </chakra.button>
      </TruncatedTextTooltip>
      <div id="own-hint">own hint</div>
      <div>events: { events.join(',') || 'none' }</div>
    </chakra.div>
  );
};
