import type { FlexProps } from '@chakra-ui/react';
import { Flex } from '@chakra-ui/react';
import React from 'react';

import { Skeleton } from 'toolkit/chakra/skeleton';

import AddressLabelTags, { hasAddressLabelTags, type AddressLike } from './AddressLabelTags';

interface Props extends FlexProps {
  addresses: Array<AddressLike | null | undefined>;
  isLoading?: boolean;
}

// The "Label" row of a mobile list item. Renders nothing when the addresses have no labels.
const AddressLabelRow = ({ addresses, isLoading, fontSize, ...rest }: Props) => {
  if (!hasAddressLabelTags(addresses)) {
    return null;
  }

  return (
    <Flex columnGap={ 2 } alignItems="flex-start" { ...rest }>
      <Skeleton loading={ isLoading } fontSize={ fontSize } fontWeight={ 500 } flexShrink={ 0 }>Label</Skeleton>
      <AddressLabelTags addresses={ addresses } isLoading={ isLoading }/>
    </Flex>
  );
};

export default AddressLabelRow;
