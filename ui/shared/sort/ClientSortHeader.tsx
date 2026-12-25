import React from 'react';

import type { TableColumnHeaderProps } from 'toolkit/chakra/table';
import { TableColumnHeader, TableColumnHeaderSortable } from 'toolkit/chakra/table';

interface Props<Field extends string> extends TableColumnHeaderProps {
  sortField: Field;
  sortValue?: string;
  onSortToggle?: (field: Field) => void;
}

// A table header for useClientSort. It is plain text when the list cannot be sorted.
const ClientSortHeader = <Field extends string>({ sortField, sortValue, onSortToggle, ...rest }: Props<Field>) => {
  if (!sortValue || !onSortToggle) {
    return <TableColumnHeader { ...rest }/>;
  }

  return <TableColumnHeaderSortable sortField={ sortField } sortValue={ sortValue } onSortToggle={ onSortToggle } { ...rest }/>;
};

export default ClientSortHeader;
