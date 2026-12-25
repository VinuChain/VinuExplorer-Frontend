import { Box } from '@chakra-ui/react';
import React from 'react';

import LinkTextTooltip from './LinkTextTooltip';

interface Props {
  count?: number;
  hasOwnDescription?: boolean;
  textComesLater?: boolean;
  interactive?: boolean;
}

const OWN_DESCRIPTION_ID = 'own-description';

const stayOnPage = (event: React.MouseEvent) => event.preventDefault();

// test story: links with an icon and a text, where only the text has a tooltip
// the space above keeps them clear of the page corner, where a tooltip is drawn for a moment before it gets its position
// the space below each link is for its tooltip, which would cover the next link
const LinkTextTooltipStory = ({ count = 1, hasOwnDescription, textComesLater, interactive }: Props) => {
  const [ hasText, setHasText ] = React.useState(!textComesLater);
  const [ isDisabled, setIsDisabled ] = React.useState(false);

  // a moment later, as new data would do it: React runs effects and cleanups faster in answer to a click
  const handleTextClick = React.useCallback(() => {
    window.setTimeout(() => setHasText((prev) => !prev), 0);
  }, []);

  const handleTooltipClick = React.useCallback(() => {
    window.setTimeout(() => setIsDisabled((prev) => !prev), 0);
  }, []);

  return (
    <Box p={ 2 } pt="80px">
      { Array.from({ length: count }, (_, index) => (
        <Box key={ index } mb="60px">
          <a href="#target" onClick={ stayOnPage } aria-describedby={ hasOwnDescription ? OWN_DESCRIPTION_ID : undefined }>
            <span>icon</span>{ ' ' }
            { hasText && (
              <LinkTextTooltip
                // an element of its own, so that a test can tell it from the hidden description
                content={ <span>{ `full text ${ index }` }</span> }
                description={ `full text ${ index }` }
                disabled={ isDisabled }
                interactive={ interactive }
              >
                <span>text</span>
              </LinkTextTooltip>
            ) }
          </a>
        </Box>
      )) }
      { hasOwnDescription && <p id={ OWN_DESCRIPTION_ID }>own description</p> }
      <button onClick={ handleTextClick }>{ hasText ? 'Remove' : 'Add' }</button>
      <button onClick={ handleTooltipClick }>{ isDisabled ? 'Enable' : 'Disable' }</button>
    </Box>
  );
};

export default LinkTextTooltipStory;
