import { Box } from '@chakra-ui/react';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import type { NextRouter } from 'next/router';
import React from 'react';

import { Link } from '../../chakra/link';
import { TruncatedText } from './TruncatedText';
import { TruncatedTextTooltip } from './TruncatedTextTooltip';

interface LinkStoryProps {
  texts: Array<string>;
  count?: number;
}

// test story: links with an icon and texts, and a router that stays on the page and shows where the links lead
// the space above keeps them clear of the page corner, where a tooltip is drawn for a moment before it gets its position
export const TruncatedTextLinkStory = ({ texts, count = 1 }: LinkStoryProps) => {
  const [ target, setTarget ] = React.useState('nowhere');
  const [ clickCount, setClickCount ] = React.useState(0);

  const router = React.useMemo(() => ({
    pathname: '/',
    push: async(url: string) => {
      setTarget(url);
      return true;
    },
    prefetch: async() => {},
  }) as unknown as NextRouter, []);

  const handleLinkClick = React.useCallback(() => {
    setClickCount((prev) => prev + 1);
  }, []);

  return (
    <RouterContext.Provider value={ router }>
      <Box p={ 2 } pt="80px">
        { Array.from({ length: count }, (_, index) => (
          <Link key={ index } href={ `/target/${ index }` } onClick={ handleLinkClick } display="flex" gap={ 2 } w="fit-content">
            <span>icon</span>
            { texts.map((text) => <TruncatedText key={ text } text={ text } w="100px"/>) }
          </Link>
        )) }
        <button>Next</button>
        <div>routed to { target }</div>
        <div>clicks on the link: { clickCount }</div>
      </Box>
    </RouterContext.Provider>
  );
};

// test story: a link that is itself the shortened text
export const TruncatedLinkStory = ({ text }: { text: string }) => (
  <Box p={ 2 } pt="80px">
    <TruncatedTextTooltip label={ text }>
      <Link href="/target" display="block" w="100px" overflow="hidden" textOverflow="ellipsis" whiteSpace="nowrap">{ text }</Link>
    </TruncatedTextTooltip>
  </Box>
);

// test story: a shortened text in a clickable row that is not a link
export const TruncatedTextRowStory = ({ text }: { text: string }) => {
  const [ clickCount, setClickCount ] = React.useState(0);

  const handleRowClick = React.useCallback(() => {
    setClickCount((prev) => prev + 1);
  }, []);

  return (
    <Box p={ 2 } pt="80px">
      <Box onClick={ handleRowClick } display="flex" gap={ 2 } w="fit-content" cursor="pointer">
        <span>icon</span>
        <TruncatedText text={ text } w="100px"/>
      </Box>
      <div>clicks on the row: { clickCount }</div>
    </Box>
  );
};
