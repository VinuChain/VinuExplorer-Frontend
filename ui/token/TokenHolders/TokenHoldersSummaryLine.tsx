import { Text } from '@chakra-ui/react';
import React from 'react';

interface Props {
  loadedCount: number;
  totalCount: number | undefined;
}

const TokenHoldersSummaryLine = ({ loadedCount, totalCount }: Props) => {
  if (!totalCount) {
    return null;
  }

  const total = totalCount.toLocaleString();

  return (
    <Text color="text.secondary" fontSize="sm" my={ 2 }>
      { loadedCount && loadedCount < totalCount ?
        `Top ${ loadedCount.toLocaleString() } holders (from a total of ${ total } holders)` :
        `${ total } holders` }
    </Text>
  );
};

export default TokenHoldersSummaryLine;
