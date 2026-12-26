import type { BoxProps } from '@chakra-ui/react';
import { Box } from '@chakra-ui/react';
import React from 'react';

import HashStringShortenDynamic from './HashStringShortenDynamic';

interface Props {
  hash: string;
  font: string;
  groups: Array<{ count: number; weight?: BoxProps['fontWeight'] }>;
}

// test story: hashes in narrow boxes, and a button that adds the next group of them
const HashStringShortenDynamicStory = ({ hash, font, groups }: Props) => {
  const [ groupsNum, setGroupsNum ] = React.useState(1);

  const handleClick = React.useCallback(() => {
    setGroupsNum((prev) => prev + 1);
  }, []);

  return (
    <>
      <button onClick={ handleClick }>add</button>
      { groups.slice(0, groupsNum).flatMap(({ count, weight = 500 }, groupIndex) => Array.from({ length: count }, (_, index) => (
        <Box
          key={ `${ groupIndex }_${ index }` }
          w="200px"
          fontSize="16px"
          fontWeight={ weight }
          css={{ fontFamily: font }}
          overflow="hidden"
          whiteSpace="nowrap"
        >
          <HashStringShortenDynamic hash={ hash }/>
        </Box>
      ))) }
    </>
  );
};

export default HashStringShortenDynamicStory;
