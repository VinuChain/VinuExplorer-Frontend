import BigNumber from 'bignumber.js';

export type SortValue = string | number | BigNumber | null | undefined;
export type SortDirection = 'asc' | 'desc';

const isBlank = (value: SortValue): value is null | undefined | '' => value === null || value === undefined || value === '';

function compareValues(a: Exclude<SortValue, null | undefined>, b: Exclude<SortValue, null | undefined>) {
  if (BigNumber.isBigNumber(a) && BigNumber.isBigNumber(b)) {
    return a.comparedTo(b);
  }

  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }

  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

// Rows without a value go last in both directions; equal rows keep their rank order.
export default function sortRankedRows<Row extends { rank: number }>(
  rows: Array<Row>,
  getValue: (row: Row) => SortValue,
  direction: SortDirection,
): Array<Row> {
  const sign = direction === 'asc' ? 1 : -1;

  return [ ...rows ].sort((a, b) => {
    const aValue = getValue(a);
    const bValue = getValue(b);

    if (isBlank(aValue) || isBlank(bValue)) {
      return Number(isBlank(aValue)) - Number(isBlank(bValue)) || a.rank - b.rank;
    }

    return sign * compareValues(aValue, bValue) || a.rank - b.rank;
  });
}
