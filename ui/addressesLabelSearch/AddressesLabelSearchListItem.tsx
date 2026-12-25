import { Flex, HStack } from '@chakra-ui/react';
import React from 'react';

import type { AddressesItem } from 'types/api/addresses';

import { currencyUnits } from 'lib/units';
import { Skeleton } from 'toolkit/chakra/skeleton';
import AddressEntity from 'ui/shared/entities/address/AddressEntity';
import EntityTag from 'ui/shared/EntityTags/EntityTag';
import { getAddressLabelTags } from 'ui/shared/EntityTags/utils';
import ListItemMobile from 'ui/shared/ListItemMobile/ListItemMobile';
import NativeCoinValue from 'ui/shared/value/NativeCoinValue';

type Props = {
  item: AddressesItem;
  index: number;
  isLoading?: boolean;
};

const AddressesLabelSearchListItem = ({
  item,
  index,
  isLoading,
}: Props) => {

  // A search for the "General" category has to show that label.
  const labelTags = getAddressLabelTags(item.metadata?.tags, { withGeneric: true });

  return (
    <ListItemMobile rowGap={ 3 }>
      <HStack gap={ 2 } maxW="100%" alignItems="center">
        <Skeleton loading={ isLoading } fontSize="sm" fontWeight={ 600 } color="text.secondary" flexShrink={ 0 }>
          #{ index }
        </Skeleton>
        <AddressEntity
          address={ item }
          isLoading={ isLoading }
          fontWeight={ 700 }
          w="100%"
          minW={ 0 }
        />
      </HStack>
      { labelTags.length > 0 && (
        <Flex columnGap={ 1 } rowGap={ 1 } flexWrap="wrap">
          { labelTags.map((tag) => (
            <EntityTag
              key={ tag.slug }
              data={ tag }
              isLoading={ isLoading }
            />
          )) }
        </Flex>
      ) }
      <HStack gap={ 3 } maxW="100%" alignItems="flex-start">
        <Skeleton loading={ isLoading } fontSize="sm" fontWeight={ 500 } flexShrink={ 0 }>{ `Balance ${ currencyUnits.ether }` }</Skeleton>
        <NativeCoinValue
          amount={ item.coin_balance }
          noSymbol
          loading={ isLoading }
          fontSize="sm"
          color="text.secondary"
        />
      </HStack>
      <HStack gap={ 3 }>
        <Skeleton loading={ isLoading } fontSize="sm" fontWeight={ 500 }>Txn count</Skeleton>
        <Skeleton loading={ isLoading } fontSize="sm" color="text.secondary">
          <span>{ Number(item.transactions_count).toLocaleString() }</span>
        </Skeleton>
      </HStack>
    </ListItemMobile>
  );
};

export default React.memo(AddressesLabelSearchListItem);
