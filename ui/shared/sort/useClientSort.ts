import React from 'react';

import getItemIndex from 'lib/getItemIndex';

import sortRankedRows, { type SortDirection, type SortValue } from './sortRankedRows';

export interface RankedRow<Item> {
  item: Item;
  rank: number;
}

interface Params<Item, Field extends string> {
  items: Array<Item> | undefined;
  page: number;
  // Keep this function the same between renders.
  getValue: (row: RankedRow<Item>, field: Field) => SortValue;
  // Sorting covers only the fetched rows, so enable it only when they are the whole result set.
  isEnabled: boolean;
}

// Numbers the rows of a list and sorts them in the browser. Without sorting, the header props are undefined.
export default function useClientSort<Item, Field extends string>({ items, page, getValue, isEnabled }: Params<Item, Field | 'rank'>) {
  const [ sort, setSort ] = React.useState<{ field: Field | 'rank'; direction: SortDirection }>({ field: 'rank', direction: 'asc' });

  const rows = React.useMemo(() => {
    const rankedRows = items?.map((item, index) => ({ item, rank: getItemIndex(index, page) }));
    return rankedRows && isEnabled ? sortRankedRows(rankedRows, (row) => getValue(row, sort.field), sort.direction) : rankedRows;
  }, [ items, page, getValue, isEnabled, sort ]);

  const handleSortToggle = React.useCallback((field: Field | 'rank') => {
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  }, []);

  return {
    rows,
    sortValue: isEnabled ? `${ sort.field }_${ sort.direction }` : undefined,
    onSortToggle: isEnabled ? handleSortToggle : undefined,
  };
}
