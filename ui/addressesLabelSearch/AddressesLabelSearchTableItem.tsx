import React from 'react';

import type { AddressesItem } from 'types/api/addresses';

import { Skeleton } from 'toolkit/chakra/skeleton';
import { TableCell, TableRow } from 'toolkit/chakra/table';
import AddressLabelTags from 'ui/shared/address/AddressLabelTags';
import AddressEntity from 'ui/shared/entities/address/AddressEntity';
import NativeCoinValue from 'ui/shared/value/NativeCoinValue';

type Props = {
  item: AddressesItem;
  index: number;
  isLoading?: boolean;
};

const AddressesLabelSearchTableItem = ({
  item,
  index,
  isLoading,
}: Props) => {

  return (
    <TableRow>
      <TableCell py={ 3 } color="text.secondary" fontWeight={ 600 } whiteSpace="nowrap">
        <Skeleton loading={ isLoading } display="inline-block">
          { index }
        </Skeleton>
      </TableCell>
      <TableCell py={ 3 }>
        <AddressEntity
          address={ item }
          isLoading={ isLoading }
          fontWeight={ 700 }
          my="2px"
        />
      </TableCell>
      <TableCell py={ 3 } verticalAlign="middle">
        { /* A search for the "General" category has to show that label. */ }
        <AddressLabelTags addresses={ [ item ] } isLoading={ isLoading } withGeneric/>
      </TableCell>
      <TableCell py={ 3 } isNumeric>
        <NativeCoinValue
          amount={ item.coin_balance }
          noSymbol
          loading={ isLoading }
          lineHeight="24px"
        />
      </TableCell>
      <TableCell py={ 3 } isNumeric>
        <Skeleton loading={ isLoading } display="inline-block" lineHeight="24px">
          { Number(item.transactions_count).toLocaleString() }
        </Skeleton>
      </TableCell>
    </TableRow>
  );
};

export default React.memo(AddressesLabelSearchTableItem);
