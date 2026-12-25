import { Box } from '@chakra-ui/react';
import React from 'react';

import PageTitle from './PageTitle';

interface Props {
  font: string;
  titles: Array<string>;
}

// test story: a page title in the given font, and a button that replaces its text in place
// the space above keeps the title clear of the page corner, where a tooltip is drawn for a moment before it gets its position
const PageTitleTruncationStory = ({ font, titles }: Props) => {
  const [ index, setIndex ] = React.useState(0);

  const handleClick = React.useCallback(() => {
    setIndex((prev) => prev + 1);
  }, []);

  return (
    <Box pt="100px" css={{ '& h1': { fontFamily: font } }}>
      <PageTitle title={ titles[index] }/>
      <button onClick={ handleClick }>next title</button>
    </Box>
  );
};

export default PageTitleTruncationStory;
