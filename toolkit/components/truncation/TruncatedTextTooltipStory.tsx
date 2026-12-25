import { chakra } from '@chakra-ui/react';
import React from 'react';

import { TruncatedTextTooltip } from './TruncatedTextTooltip';

interface Props {
  interactive?: boolean;
}

// test story: focusable text that fits only when the viewport is wide
// the space above keeps it clear of the page corner, where a tooltip is drawn for a moment before it gets its position
export const TruncatedTextTooltipStory = ({ interactive }: Props) => (
  <chakra.div w="40vw" p={ 2 } pt="80px">
    <TruncatedTextTooltip
      label={ <span>full text <a href="#details">details</a></span> }
      interactive={ interactive }
    >
      <chakra.button display="block" maxW="100%" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">
        a long text that does not fit
      </chakra.button>
    </TruncatedTextTooltip>
  </chakra.div>
);
