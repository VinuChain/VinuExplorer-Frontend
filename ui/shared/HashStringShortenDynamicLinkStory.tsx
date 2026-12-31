import { Box } from '@chakra-ui/react';
import React from 'react';

import { Link } from 'toolkit/chakra/link';

import HashStringShortenDynamic from './HashStringShortenDynamic';

interface Props {
  hashes: Array<string>;
}

// test story: a link that stays on the page while its hash changes, as when the next block opens
const HashStringShortenDynamicLinkStory = ({ hashes }: Props) => {
  const [ index, setIndex ] = React.useState(0);

  const handleClick = React.useCallback(() => {
    setIndex((prev) => prev + 1);
  }, []);

  return (
    <Box w="200px" mt="100px">
      <Link href="#hash" display="block" overflow="hidden" whiteSpace="nowrap">
        <HashStringShortenDynamic hash={ hashes[index] }/>
      </Link>
      <button onClick={ handleClick }>change</button>
    </Box>
  );
};

export default HashStringShortenDynamicLinkStory;
